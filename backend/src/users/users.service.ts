import {
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { DecodedIdToken } from 'firebase-admin/auth';
import { Model } from 'mongoose';
import { User, UserDocument } from './schemas/user.schema';
import { Reminder } from '../reminders/schemas/reminder.schema';
import { FirebaseAdminService } from '../auth/firebase-admin';
import { FieldValue, Firestore } from 'firebase-admin/firestore';

export interface UserProfile {
  id: string;
  firebaseUid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
  photoURL: string | null;
  signInProvider: string | null;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
    @InjectModel(Reminder.name)
    private readonly reminderModel: Model<Reminder>,
    private readonly firebaseAdmin: FirebaseAdminService,
  ) {}

  async getOrCreateProfile(token: DecodedIdToken): Promise<UserProfile> {
    const updates: Partial<User> & { lastSeenAt?: Date } = {
      emailVerified: token.email_verified === true,
      lastSeenAt: new Date(),
    };

    if (typeof token.email === 'string') updates.email = token.email;
    if (typeof token.name === 'string') updates.displayName = token.name;
    if (typeof token.picture === 'string') updates.photoURL = token.picture;

    const provider = token.firebase?.sign_in_provider;
    if (typeof provider === 'string') updates.signInProvider = provider;

    const user = await this.userModel.findOneAndUpdate(
      { firebaseUid: token.uid },
      {
        $set: updates,
        $setOnInsert: { firebaseUid: token.uid },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      },
    ) as UserDocument | null;

    if (!user) {
      throw new InternalServerErrorException('Unable to load user profile.');
    }

    return {
      id: user._id.toString(),
      firebaseUid: user.firebaseUid,
      email: user.email ?? null,
      emailVerified: user.emailVerified,
      displayName: user.displayName ?? null,
      photoURL: user.photoURL ?? null,
      signInProvider: user.signInProvider ?? null,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  async deleteAccount(token: DecodedIdToken): Promise<{ deleted: true }> {
    await this.reminderModel.deleteMany({ firebaseUid: token.uid }).exec();
    await this.userModel.deleteMany({ firebaseUid: token.uid }).exec();

    const db = this.firebaseAdmin.getFirestore();
    await db.recursiveDelete(db.doc(`users/${token.uid}`));
    await db.recursiveDelete(db.doc(`public_profiles/${token.uid}`));

    const outgoingShares = await db.collection('shared_tasks')
      .where('fromUid', '==', token.uid).get();
    const incomingShares = typeof token.email === 'string'
      ? await db.collection('shared_tasks')
        .where('toEmail', '==', token.email.toLowerCase()).get()
      : null;
    const sharedTaskIds = new Set<string>();
    for (const snapshot of [...outgoingShares.docs, ...(incomingShares?.docs || [])]) {
      sharedTaskIds.add(snapshot.id);
    }
    if (sharedTaskIds.size) {
      await this.deleteRefsInBatches(db, [...sharedTaskIds].map((id) => db.doc(`shared_tasks/${id}`)));
    }

    await this.removeUserFromSharedCollections(db, token.uid, token.email);
    await this.deleteStandaloneUserRecords(db, token.uid, token.email);

    try {
      await this.firebaseAdmin.getAuth().deleteUser(token.uid);
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error
        ? String(error.code)
        : '';
      if (!code.includes('auth/user-not-found')) throw error;
    }
    return { deleted: true };
  }

  private async deleteStandaloneUserRecords(
    db: Firestore,
    uid: string,
    email?: string,
  ): Promise<void> {
    await Promise.all([
      db.collection('ai_usage').doc(uid).delete(),
      db.collection('payment_order_usage').doc(uid).delete(),
      db.collection('referral_claims').doc(uid).delete(),
    ]);

    for (const collectionName of ['crash_reports', 'processed_payments', 'push_deliveries']) {
      const snapshots = await db.collection(collectionName).where('uid', '==', uid).get();
      if (!snapshots.empty) await this.deleteRefsInBatches(db, snapshots.docs.map((snapshot) => snapshot.ref));
    }

    const ownerActivity = await db.collection('owner_activity').where('targetUid', '==', uid).get();
    if (!ownerActivity.empty) {
      await this.deleteRefsInBatches(db, ownerActivity.docs.map((snapshot) => snapshot.ref));
    }

    const referralClaims = await db.collection('referral_claims').where('referrerUid', '==', uid).get();
    if (!referralClaims.empty) {
      await this.deleteRefsInBatches(db, referralClaims.docs.map((snapshot) => snapshot.ref));
    }
    const referredUsers = await db.collection('users').where('referredBy', '==', uid).get();
    for (let offset = 0; offset < referredUsers.docs.length; offset += 450) {
      const batch = db.batch();
      for (const snapshot of referredUsers.docs.slice(offset, offset + 450)) {
        batch.update(snapshot.ref, { referredBy: FieldValue.delete() });
      }
      await batch.commit();
    }

    if (typeof email === 'string' && email) {
      const sharedShares = await db.collection('shared_tasks')
        .where('toEmail', '==', email.toLowerCase()).get();
      if (!sharedShares.empty) {
        await this.deleteRefsInBatches(db, sharedShares.docs.map((snapshot) => snapshot.ref));
      }
    }
  }

  private async deleteRefsInBatches(db: Firestore, refs: Array<{ path: string }>): Promise<void> {
    // Firestore write batches are limited to 500 operations. Leave headroom
    // so account deletion remains reliable for users with large histories.
    for (let offset = 0; offset < refs.length; offset += 450) {
      const batch = db.batch();
      for (const ref of refs.slice(offset, offset + 450)) batch.delete(db.doc(ref.path));
      await batch.commit();
    }
  }

  private async removeUserFromSharedCollections(
    db: Firestore,
    uid: string,
    email?: string,
  ): Promise<void> {
    // Remove the departing user's own contributions before removing membership.
    // Otherwise their task and wallet-entry documents would remain in other
    // members' shared collections after the account and private profile vanish.
    const [createdTasks, paidEntries] = await Promise.all([
      db.collectionGroup('tasks').where('addedByUid', '==', uid).get(),
      db.collectionGroup('entries').where('paidByUid', '==', uid).get(),
    ]);
    const contributionRefs = [
      ...createdTasks.docs.map((snapshot) => snapshot.ref),
      ...paidEntries.docs.map((snapshot) => snapshot.ref),
    ];
    if (contributionRefs.length) await this.deleteRefsInBatches(db, contributionRefs);

    for (const collectionName of ['workspaces', 'family_wallets']) {
      const owned = await db.collection(collectionName).where('ownerUid', '==', uid).get();
      for (const snapshot of owned.docs) {
        await db.recursiveDelete(snapshot.ref);
      }

      if (typeof email !== 'string' || !email) continue;
      const memberships = await db.collection(collectionName)
        .where('members', 'array-contains', email.toLowerCase()).get();
      for (const snapshot of memberships.docs) {
        if (snapshot.data().ownerUid === uid) continue;
        const emailKey = email.toLowerCase();
        if (collectionName === 'family_wallets') {
          const memberNames = snapshot.data().memberNames;
          const nextMemberNames = memberNames && typeof memberNames === 'object' && !Array.isArray(memberNames)
            ? { ...memberNames }
            : {};
          delete nextMemberNames[emailKey];
          await snapshot.ref.update({
            members: FieldValue.arrayRemove(emailKey),
            memberNames: nextMemberNames,
          });
        } else {
          // Workspaces do not have a memberNames field; keep their schema minimal.
          await snapshot.ref.update({ members: FieldValue.arrayRemove(emailKey) });
        }
      }
    }
  }
}
