import { prisma } from '@libs/database/prisma/prisma';
import { ConfigService } from '@nestjs/config';

import { PackManagerRoleSync } from './pack-manager-role-sync';

jest.mock('uuid', () => ({ validate: jest.fn(() => true) }));
jest.mock('@libs/database/prisma/prisma', () => ({
  prisma: { user: { findMany: jest.fn() }, $transaction: jest.fn() },
}));

describe('pending pack manager role changes', () => {
  const auth = { findOrCreate: jest.fn(), setRoleMembership: jest.fn() };
  const tx = {
    $queryRaw: jest.fn(),
    pack: { findFirst: jest.fn() },
    user: { update: jest.fn() },
  };
  const worker = new PackManagerRoleSync(
    new ConfigService({ AUTH0_MANAGER_ROLE_ID: 'manager' }),
    auth,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    (prisma.user.findMany as jest.Mock).mockResolvedValue([{ id: 'owner' }]);
    (prisma.$transaction as jest.Mock).mockImplementation((work) => work(tx));
    tx.$queryRaw.mockResolvedValue([{ externalAuthId: 'auth0|owner' }]);
  });

  it.each([true, false])('reconciles membership from current ownership (%s)', async (ownsPack) => {
    tx.pack.findFirst.mockResolvedValue(ownsPack ? { id: 'pack' } : null);
    await worker.syncPending();
    expect(tx.pack.findFirst).toHaveBeenCalledWith({
      where: { ownerId: 'owner' },
      select: { id: true },
    });
    expect(auth.setRoleMembership).toHaveBeenCalledWith('auth0|owner', 'manager', ownsPack);
    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'owner' },
      data: { packManagerRoleSyncPending: false },
    });
  });

  it('leaves a failed change pending and retries it on the next pass', async () => {
    tx.pack.findFirst.mockResolvedValue(null);
    auth.setRoleMembership.mockRejectedValueOnce(new Error('Auth0 unavailable'));
    await worker.syncPending();
    expect(tx.user.update).not.toHaveBeenCalled();
    await worker.syncPending();
    expect(auth.setRoleMembership).toHaveBeenCalledTimes(2);
    expect(tx.user.update).toHaveBeenCalledTimes(1);
  });

  it('skips a user already being processed by another backend', async () => {
    tx.$queryRaw.mockResolvedValue([]);
    await worker.syncPending();
    expect(auth.setRoleMembership).not.toHaveBeenCalled();
  });

  it('keeps staging from changing roles on the production tenant by default', async () => {
    const staging = new PackManagerRoleSync(new ConfigService({ ENV: 'staging' }), auth);
    await staging.syncPending();
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });
});
