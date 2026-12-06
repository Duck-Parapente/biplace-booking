import { prisma } from '@libs/database/prisma/prisma';
import { UUID } from '@libs/ddd/uuid.value-object';
import { PackEntity } from '@modules/pack/domain/pack.entity';
import { ConflictException, ServiceUnavailableException } from '@nestjs/common';

import { PackManagerRoleSync } from './pack-manager-role-sync';

jest.mock('uuid', () => ({ validate: jest.fn(() => true) }));
jest.mock('@libs/database/prisma/prisma', () => ({ prisma: { $transaction: jest.fn() } }));

describe('synchronous MANAGER role changes', () => {
  const pack = PackEntity.create({ label: 'Pack', ownerId: UUID.random() }, {});
  const newOwner = { id: pack.ownerId.uuid, externalAuthId: 'auth0|new', ownedPacks: [] };
  const oldOwner = { id: 'old', externalAuthId: 'auth0|old', ownedPacks: [{ id: pack.id.uuid }] };
  const tx = { $queryRaw: jest.fn(), user: { findMany: jest.fn() } };
  const auth = { findOrCreate: jest.fn(), hasManagerRole: jest.fn(), setManagerRole: jest.fn() };
  const sync = new PackManagerRoleSync(auth);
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
    auth.hasManagerRole.mockImplementation((id) => Promise.resolve(members.has(id)));
    auth.setManagerRole.mockImplementation(async (id, assigned) => {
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
    expect(auth.setManagerRole).toHaveBeenCalledTimes(1);
  });

  it.each([undefined, oldOwner.id])(
    'blocks the write if the role lookup fails (previous owner %s)',
    async (previous) => {
      auth.hasManagerRole.mockRejectedValue(new Error('Auth0 unavailable'));
      await expect(sync.save(pack, previous, persist)).rejects.toThrow(ServiceUnavailableException);
      expect(auth.setManagerRole).not.toHaveBeenCalled();
      expect(persist).not.toHaveBeenCalled();
    },
  );

  it('restores both roles if Auth0 applies a revocation but its response is lost', async () => {
    auth.setManagerRole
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
    expect(auth.setManagerRole).not.toHaveBeenCalledWith(newOwner.externalAuthId, false);
  });

  it('rejects a stale transfer before contacting Auth0', async () => {
    tx.user.findMany.mockResolvedValue([newOwner, { ...oldOwner, ownedPacks: [] }]);
    await expect(sync.save(pack, oldOwner.id, persist)).rejects.toThrow(ConflictException);
    expect(auth.hasManagerRole).not.toHaveBeenCalled();
    expect(persist).not.toHaveBeenCalled();
  });

  it('saves ordinary edits without contacting Auth0', async () => {
    await sync.save(pack, newOwner.id, persist);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(auth.hasManagerRole).not.toHaveBeenCalled();
    expect(persist).toHaveBeenCalledTimes(1);
  });
});
