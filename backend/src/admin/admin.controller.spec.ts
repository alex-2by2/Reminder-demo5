import { BadRequestException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { AdminController } from './admin.controller';
import { OwnerAuthenticationGuard } from './owner-authentication.guard';
import { OwnerGuard } from './owner.guard';
import { AdminService } from './admin.service';

describe('AdminController', () => {
  const admin = {
    getOverview: jest.fn(),
    listUsers: jest.fn(),
    setUserDisabled: jest.fn(),
    listCrashReports: jest.fn(),
    listReferrals: jest.fn(),
    recordOwnerActivity: jest.fn().mockResolvedValue({ recorded: true }),
    listOwnerActivity: jest.fn().mockResolvedValue({ activities: [] }),
  } as unknown as AdminService;
  const controller = new AdminController(admin);
  beforeEach(() => jest.clearAllMocks());

  it('applies Owner ID session authentication before owner authorization', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, AdminController)).toEqual([
      OwnerAuthenticationGuard, OwnerGuard,
    ]);
  });

  it('returns the configured Owner ID session identity', () => {
    const request = { ownerSession: { ownerId: 'configured-owner-id' } } as any;
    expect(controller.getAccess(request)).toEqual({ access: 'owner', uid: 'configured-owner-id' });
  });

  it('rejects a missing or non-boolean disabled field before calling the service', async () => {
    const request = { ownerSession: { ownerId: 'owner-1' } } as any;
    await expect(controller.setUserDisabled('user-1', {}, request)).rejects.toBeInstanceOf(BadRequestException);
    await expect(controller.setUserDisabled('user-1', { disabled: 'true' }, request)).rejects.toBeInstanceOf(BadRequestException);
    expect(admin.recordOwnerActivity).not.toHaveBeenCalled();
    expect(admin.setUserDisabled).not.toHaveBeenCalled();
  });

  it('passes Owner ID session identity to account-change audit records', async () => {
    const result = { uid: 'user-2', disabled: true };
    (admin.setUserDisabled as jest.Mock).mockResolvedValue(result);
    const response = await controller.setUserDisabled('user-2', { disabled: true }, {
      ownerSession: { ownerId: 'configured-owner-id' },
    } as any);
    expect(admin.setUserDisabled).toHaveBeenCalledWith('user-2', true, 'configured-owner-id');
    expect(response).toEqual(result);
  });

  it('records the owner and target before changing a user access state', async () => {
    (admin.setUserDisabled as jest.Mock).mockResolvedValue({ uid: 'user-3', disabled: true });
    const response = await controller.setUserDisabled('user-3', { disabled: true }, {
      ownerSession: { ownerId: 'owner-1' },
    } as any);

    expect(admin.recordOwnerActivity).toHaveBeenCalledWith('owner-1', 'user_disable_attempted', 'user-3');
    expect(admin.setUserDisabled).toHaveBeenCalledWith('user-3', true, 'owner-1');
    expect(admin.recordOwnerActivity).toHaveBeenCalledWith('owner-1', 'user_disable_succeeded', 'user-3');
    expect(response).toEqual({ uid: 'user-3', disabled: true });
  });

  it('exposes the bounded Owner activity history endpoint', () => {
    controller.listOwnerActivity('30', 'Y3Vyc29y');
    expect(admin.listOwnerActivity).toHaveBeenCalledWith('30', 'Y3Vyc29y');
  });


  it('returns a successful account change even if the completion audit write fails', async () => {
    (admin.setUserDisabled as jest.Mock).mockResolvedValue({ uid: 'user-4', disabled: false });
    (admin.recordOwnerActivity as jest.Mock)
      .mockResolvedValueOnce({ recorded: true })
      .mockRejectedValueOnce(new Error('audit unavailable'));
    await expect(controller.setUserDisabled('user-4', { disabled: false }, {
      ownerSession: { ownerId: 'owner-1' },
    } as any)).resolves.toEqual({ uid: 'user-4', disabled: false });
    expect(admin.recordOwnerActivity).toHaveBeenCalledWith('owner-1', 'user_enable_succeeded', 'user-4');
  });
});
