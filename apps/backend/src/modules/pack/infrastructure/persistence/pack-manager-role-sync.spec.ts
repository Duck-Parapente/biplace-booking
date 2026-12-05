import { prisma } from '@libs/database/prisma/prisma';
import { UUID } from '@libs/ddd/uuid.value-object';
import { PackEntity } from '@modules/pack/domain/pack.entity';
import { ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { PackManagerRoleSync } from './pack-manager-role-sync';

jest.mock('uuid', () => ({ validate: jest.fn(() => true) }));
jest.mock('@libs/database/prisma/prisma', () => ({ prisma: { $transaction: jest.fn() } }));

describe('synchronous MANAGER role changes', () => {
  const pack = PackEntity.create({ label: 'Pack', ownerId: UUID.random() }, {});
  const newOwner = { id: pack.ownerId.uuid, externalAuthId: 'auth0|new', ownedPacks: [] };
  const oldOwner = { id: 'old', externalAuthId: 'auth0|old', ownedPacks: [{ id: pack.id.uuid }] };
  const tx = { $queryRaw: jest.fn(), user: { findMany: jest.fn() } };
  const auth = { findOrCreate: jest.fn(), hasRole: jest.fn(), setRoleMembership: jest.fn() };
  const sync = new PackManagerRoleSync(
    new ConfigService({ AUTH0_MANAGER_ROLE_ID: 'manager' }),
    auth,
  );
  const persist = jest.fn();
  const members = new Set<string>();

  beforeEach(() => {
    jest.resetAllMocks();
    members.clear();
    members.add(oldOwner.externalAuthId);
    (prisma.$transaction as jest.Mock).mockImplementation((work) => work(tx));
    tx.user.findMany.mockImplementation(({ where }) =>
      [oldOwner, newOwner].filter(({ id }) => where.id.in.includes(id)),
    );
    auth.hasRole.mockImplementation((id) => Promise.resolve(members.has(id)));
    auth.setRoleMembership.mockImplementation(async (id, _roleId, assigned) => {
      if (assigned) members.add(id);
      else members.delete(id);
    });
  });

  it('grants the first owner the role before creating the pack', async () => {
    persist.mockImplementation(async () => expect(members.has(newOwner.externalAuthId)).toBe(true));
    await sync.save(pack, undefined, persist);
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('waits for both role changes before saving a transfer', async () => {
    persist.mockImplementation(async () => expect([...members]).toEqual([newOwner.externalAuthId]));
    await sync.save(pack, oldOwner.id, persist);
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('preserves the role if the previous owner retains another pack', async () => {
    tx.user.findMany.mockResolvedValue([
      newOwner,
      { ...oldOwner, ownedPacks: [...oldOwner.ownedPacks, { id: 'archived' }] },
    ]);
    await sync.save(pack, oldOwner.id, persist);
    expect(members.has(oldOwner.externalAuthId)).toBe(true);
    expect(auth.setRoleMembership).toHaveBeenCalledTimes(1);
  });

  it.each([undefined, oldOwner.id])(
    'blocks the write if the role lookup fails (previous owner %s)',
    async (previous) => {
      auth.hasRole.mockRejectedValue(new Error('Auth0 unavailable'));
      await expect(sync.save(pack, previous, persist)).rejects.toThrow(ServiceUnavailableException);
      expect(auth.setRoleMembership).not.toHaveBeenCalled();
      expect(persist).not.toHaveBeenCalled();
    },
  );

  it('restores both roles if Auth0 applies a revocation but its response is lost', async () => {
    auth.setRoleMembership
      .mockImplementationOnce(async (id) => {
        members.add(id);
      })
      .mockImplementationOnce(async (id) => {
        members.delete(id);
        throw new Error('timeout');
      });
    await expect(sync.save(pack, oldOwner.id, persist)).rejects.toThrow(
      ServiceUnavailableException,
    );
    expect([...members]).toEqual([oldOwner.externalAuthId]);
    expect(persist).not.toHaveBeenCalled();
    await sync.save(pack, oldOwner.id, persist);
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('preserves a pre-existing new owner role when the database write fails', async () => {
    members.add(newOwner.externalAuthId);
    persist.mockRejectedValue(new Error('database write failed'));
    await expect(sync.save(pack, oldOwner.id, persist)).rejects.toThrow('database write failed');
    expect(members).toEqual(new Set([oldOwner.externalAuthId, newOwner.externalAuthId]));
    expect(auth.setRoleMembership).not.toHaveBeenCalledWith(
      newOwner.externalAuthId,
      'manager',
      false,
    );
  });

  it('rejects a stale transfer before contacting Auth0', async () => {
    tx.user.findMany.mockResolvedValue([newOwner, { ...oldOwner, ownedPacks: [] }]);
    await expect(sync.save(pack, oldOwner.id, persist)).rejects.toThrow(ConflictException);
    expect(auth.hasRole).not.toHaveBeenCalled();
    expect(persist).not.toHaveBeenCalled();
  });

  it('saves ordinary edits and staging packs without contacting Auth0', async () => {
    await sync.save(pack, newOwner.id, persist);
    const staging = new PackManagerRoleSync(new ConfigService({ ENV: 'staging' }), auth);
    await staging.save(pack, undefined, persist);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(auth.hasRole).not.toHaveBeenCalled();
    expect(persist).toHaveBeenCalledTimes(2);
  });
});
