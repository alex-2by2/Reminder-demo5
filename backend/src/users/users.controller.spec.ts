import { UnauthorizedException } from '@nestjs/common';
import { DecodedIdToken } from 'firebase-admin/auth';
import { AuthenticatedRequest } from '../auth/firebase-auth.guard';
import { UserProfile, UsersService } from './users.service';
import { UsersController } from './users.controller';

describe('UsersController', () => {
  const getOrCreateProfile = jest.fn();
  const deleteAccount = jest.fn();
  const usersService = { getOrCreateProfile, deleteAccount } as unknown as UsersService;
  const controller = new UsersController(usersService);

  beforeEach(() => getOrCreateProfile.mockReset());
  beforeEach(() => deleteAccount.mockReset());

  it('uses only the verified request identity to load the current profile', async () => {
    const token = {
      uid: 'verified-user-uid',
      email: 'verified@example.com',
    } as DecodedIdToken;
    const profile = {
      id: 'mongo-id',
      firebaseUid: 'verified-user-uid',
      email: 'verified@example.com',
      emailVerified: true,
      displayName: null,
      photoURL: null,
      signInProvider: 'password',
      createdAt: new Date(),
      updatedAt: new Date(),
    } satisfies UserProfile;
    getOrCreateProfile.mockResolvedValue(profile);

    const request = {
      user: token,
      body: { uid: 'attacker-controlled-uid' },
    } as unknown as AuthenticatedRequest;

    await expect(controller.getCurrentUser(request)).resolves.toBe(profile);
    expect(getOrCreateProfile).toHaveBeenCalledTimes(1);
    expect(getOrCreateProfile).toHaveBeenCalledWith(token);
  });

  it('rejects a request when the authentication guard did not attach an identity', async () => {
    const request = {} as AuthenticatedRequest;

    expect(() => controller.getCurrentUser(request)).toThrow(
      UnauthorizedException,
    );
    expect(getOrCreateProfile).not.toHaveBeenCalled();
  });

  it('deletes only the account identity attached by the verified guard', async () => {
    const token = { uid: 'verified-delete-user' } as DecodedIdToken;
    deleteAccount.mockResolvedValue({ deleted: true });

    await expect(controller.deleteCurrentUser({
      user: token,
      body: { uid: 'attacker-controlled-user' },
    } as unknown as AuthenticatedRequest)).resolves.toEqual({ deleted: true });
    expect(deleteAccount).toHaveBeenCalledWith(token);
  });
});
