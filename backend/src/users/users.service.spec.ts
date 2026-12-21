import { Model } from 'mongoose';
import { DecodedIdToken } from 'firebase-admin/auth';
import { User } from './schemas/user.schema';
import { UsersService } from './users.service';

describe('UsersService', () => {
  const findOneAndUpdate = jest.fn();
  const model = { findOneAndUpdate, deleteMany: jest.fn() } as unknown as Model<User>;
  const reminderModel = { deleteMany: jest.fn() } as any;
  const firebase = {
    getFirestore: jest.fn(),
    getAuth: jest.fn(),
  } as any;
  const service = new UsersService(model, reminderModel, firebase);

  beforeEach(() => {
    findOneAndUpdate.mockReset();
    (model.deleteMany as jest.Mock).mockReset();
    reminderModel.deleteMany.mockReset();
    firebase.getFirestore.mockReset();
    firebase.getAuth.mockReset();
  });

  it('creates or updates only the profile matching the verified Firebase UID', async () => {
    const now = new Date('2026-10-31T10:00:00.000Z');
    const profile = {
      _id: { toString: () => 'mongo-user-id' },
      firebaseUid: 'verified-firebase-uid',
      email: 'person@example.com',
      emailVerified: true,
      displayName: 'Verified Person',
      photoURL: null,
      signInProvider: 'google.com',
      createdAt: now,
      updatedAt: now,
    };
    findOneAndUpdate.mockResolvedValue(profile);

    const token = {
      uid: 'verified-firebase-uid',
      email: 'person@example.com',
      email_verified: true,
      name: 'Verified Person',
      firebase: { sign_in_provider: 'google.com' },
    } as unknown as DecodedIdToken;

    const result = await service.getOrCreateProfile(token);

    expect(findOneAndUpdate).toHaveBeenCalledTimes(1);
    const [filter, update, options] = findOneAndUpdate.mock.calls[0];
    expect(filter).toEqual({ firebaseUid: 'verified-firebase-uid' });
    expect(update.$setOnInsert).toEqual({ firebaseUid: 'verified-firebase-uid' });
    expect(update.$set.email).toBe('person@example.com');
    expect(options).toMatchObject({
      new: true,
      upsert: true,
      runValidators: true,
      setDefaultsOnInsert: true,
    });
    expect(result).toEqual({
      id: 'mongo-user-id',
      firebaseUid: 'verified-firebase-uid',
      email: 'person@example.com',
      emailVerified: true,
      displayName: 'Verified Person',
      photoURL: null,
      signInProvider: 'google.com',
      createdAt: now,
      updatedAt: now,
    });
  });

  it('does not accept or use a client-supplied UID when token claims omit optional fields', async () => {
    const now = new Date();
    findOneAndUpdate.mockResolvedValue({
      _id: { toString: () => 'id-2' },
      firebaseUid: 'uid-from-token',
      email: null,
      emailVerified: false,
      displayName: null,
      photoURL: null,
      signInProvider: null,
      createdAt: now,
      updatedAt: now,
    });

    await service.getOrCreateProfile({
      uid: 'uid-from-token',
    } as unknown as DecodedIdToken);

    const [filter, update] = findOneAndUpdate.mock.calls[0];
    expect(filter).toEqual({ firebaseUid: 'uid-from-token' });
    expect(update.$setOnInsert.firebaseUid).toBe('uid-from-token');
    expect(update.$set).not.toHaveProperty('email');
    expect(update.$set).not.toHaveProperty('displayName');
  });

  it('keeps the Firebase identity active when initial MongoDB cleanup fails', async () => {
    const cleanupError = new Error('MongoDB unavailable');
    const reminderDeleteExec = jest.fn().mockRejectedValue(cleanupError);
    reminderModel.deleteMany.mockReturnValue({ exec: reminderDeleteExec });
    const deleteUser = jest.fn();
    firebase.getAuth.mockReturnValue({ deleteUser });

    await expect(service.deleteAccount({
      uid: 'verified-user',
      email: 'person@example.com',
    } as unknown as DecodedIdToken)).rejects.toBe(cleanupError);

    expect(reminderModel.deleteMany).toHaveBeenCalledWith({ firebaseUid: 'verified-user' });
    expect(model.deleteMany).not.toHaveBeenCalled();
    expect(firebase.getFirestore).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it('removes owner audit references for an account during deletion', async () => {
    const auditRef = { path: 'owner_activity/activity-1' };
    const batchDelete = jest.fn();
    const batchCommit = jest.fn().mockResolvedValue(undefined);
    const directDelete = jest.fn().mockResolvedValue(undefined);
    const db = {
      collection: jest.fn((name: string) => ({
        doc: () => ({ delete: directDelete }),
        where: (field: string) => ({
          get: jest.fn().mockResolvedValue({
            empty: !(name === 'owner_activity' && field === 'targetUid'),
            docs: name === 'owner_activity' && field === 'targetUid' ? [{ ref: auditRef }] : [],
          }),
        }),
      })),
      batch: jest.fn(() => ({ delete: batchDelete, commit: batchCommit })),
      doc: jest.fn((path: string) => ({ path })),
    };

    await (service as any).deleteStandaloneUserRecords(db, 'deleted-user', 'deleted@example.com');

    expect(batchDelete).toHaveBeenCalledWith({ path: 'owner_activity/activity-1' });
    expect(batchCommit).toHaveBeenCalledTimes(1);
  });

  it('deletes shared task and wallet contributions in bounded Firestore batches', async () => {
    const taskDocs = Array.from({ length: 451 }, (_, index) => ({
      ref: { path: `workspaces/workspace/tasks/task-${index}` },
    }));
    const entryDocs = [{ ref: { path: 'family_wallets/wallet/entries/entry-1' } }];
    const batchDelete = jest.fn();
    const batchCommit = jest.fn().mockResolvedValue(undefined);
    const workspaceUpdate = jest.fn().mockResolvedValue(undefined);
    const walletUpdate = jest.fn().mockResolvedValue(undefined);
    const workspaceSnapshot = {
      ref: { path: 'workspaces/other-workspace', update: workspaceUpdate },
      data: () => ({ ownerUid: 'other-owner', members: ['departing@example.com', 'member@example.com'] }),
    };
    const walletSnapshot = {
      ref: { path: 'family_wallets/other-wallet', update: walletUpdate },
      data: () => ({
        ownerUid: 'other-owner',
        members: ['departing@example.com', 'member@example.com'],
        memberNames: { 'departing@example.com': 'Departing', 'member@example.com': 'Member' },
      }),
    };
    const db = {
      collectionGroup: jest.fn((name: string) => ({
        where: jest.fn(() => ({
          get: jest.fn().mockResolvedValue({ docs: name === 'tasks' ? taskDocs : entryDocs }),
        })),
      })),
      collection: jest.fn((name: string) => ({
        where: jest.fn((field: string) => ({
          get: jest.fn().mockResolvedValue({
            docs: field === 'ownerUid' ? [] : [name === 'workspaces' ? workspaceSnapshot : walletSnapshot],
          }),
        })),
      })),
      batch: jest.fn(() => ({ delete: batchDelete, commit: batchCommit })),
      doc: jest.fn((path: string) => ({ path })),
    };

    await (service as any).removeUserFromSharedCollections(db, 'departing-user', 'departing@example.com');

    expect(db.collectionGroup).toHaveBeenCalledWith('tasks');
    expect(db.collectionGroup).toHaveBeenCalledWith('entries');
    expect(batchDelete).toHaveBeenCalledTimes(452);
    expect(batchCommit).toHaveBeenCalledTimes(2);
    expect(workspaceUpdate).toHaveBeenCalledWith({
      members: expect.anything(),
    });
    expect(walletUpdate).toHaveBeenCalledWith({
      members: expect.anything(),
      memberNames: { 'member@example.com': 'Member' },
    });
  });
});
