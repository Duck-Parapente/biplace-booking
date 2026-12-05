import { envKeys } from '@libs/config/env.constants';
import { prisma } from '@libs/database/prisma/prisma';
import { PackEntity } from '@modules/pack/domain/pack.entity';
import { AuthProviderPort } from '@modules/user/domain/ports/auth-provider.port';
import { AUTH_PROVIDER } from '@modules/user/user.di-tokens';
import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';

const PRODUCTION_MANAGER_ROLE_ID = 'rol_eIkxiAbUeANNczhn';
const transactionOptions = {
  isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
  timeout: 60_000,
};

async function lockOwners(tx: Prisma.TransactionClient, ids: string[]) {
  // Lock in a stable order across transfers. Read packs after obtaining the locks
  // so concurrent changes to the same user's other packs are visible.
  await tx.$queryRaw`SELECT id FROM "User" WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR NO KEY UPDATE`;
  return tx.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, externalAuthId: true, ownedPacks: { select: { id: true } } },
  });
}

interface ChangedMembership {
  userId: string;
  wasAssigned: boolean;
  packIdsBefore: Set<string>;
}

@Injectable()
export class PackManagerRoleSync {
  private readonly logger = new Logger(PackManagerRoleSync.name);
  private readonly roleId: string | undefined;

  constructor(
    config: ConfigService,
    @Inject(AUTH_PROVIDER) private readonly authProvider: AuthProviderPort,
  ) {
    this.roleId =
      config.get<string>(envKeys.auth0ManagerRoleId) ??
      (config.get<string>(envKeys.env) === 'prod' ? PRODUCTION_MANAGER_ROLE_ID : undefined);
  }

  async save(
    pack: PackEntity,
    previousOwnerId: string | undefined,
    persist: (tx: Prisma.TransactionClient) => Promise<unknown>,
  ): Promise<void> {
    const newOwnerId = pack.ownerId.uuid;
    const roleId = this.roleId;
    if (!roleId || previousOwnerId === newOwnerId) {
      await persist(prisma);
      return;
    }

    const changed: ChangedMembership[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        const ids = previousOwnerId ? [newOwnerId, previousOwnerId] : [newOwnerId];
        const owners = await lockOwners(tx, ids);
        const newOwner = owners.find(({ id }) => id === newOwnerId);
        if (!newOwner) throw new NotFoundException({ label: 'Responsable introuvable.' });
        const previous = owners.find(({ id }) => id === previousOwnerId);
        if (previousOwnerId && !previous?.ownedPacks.some(({ id }) => id === pack.id.uuid)) {
          throw new ConflictException({
            label: 'Le responsable de ce pack a changé. Recharge le pack avant de réessayer.',
          });
        }

        for (const owner of previous ? [newOwner, previous] : [newOwner]) {
          const assigned =
            owner === newOwner || owner.ownedPacks.some(({ id }) => id !== pack.id.uuid);
          try {
            const wasAssigned = await this.authProvider.hasRole(owner.externalAuthId, roleId);
            if (wasAssigned === assigned) continue;
            // A timeout can occur after Auth0 applied the request.
            changed.push({
              userId: owner.id,
              wasAssigned,
              packIdsBefore: new Set(owner.ownedPacks.map(({ id }) => id)),
            });
            await this.authProvider.setRoleMembership(owner.externalAuthId, roleId, assigned);
          } catch (cause) {
            this.logger.error(`Auth0 role check or update failed for user ${owner.id}: ${cause}`);
            throw new ServiceUnavailableException(
              {
                label:
                  'Impossible de synchroniser le rôle du responsable. Réessaie dans un instant.',
              },
              { cause },
            );
          }
        }
        await persist(tx);
      }, transactionOptions);
    } catch (error) {
      for (const change of changed.reverse()) {
        await this.restoreMembership(change, roleId);
      }
      throw error;
    }
  }

  private async restoreMembership(change: ChangedMembership, roleId: string): Promise<void> {
    try {
      await prisma.$transaction(async (tx) => {
        const [owner] = await lockOwners(tx, [change.userId]);
        if (!owner) return;
        const samePacks =
          owner.ownedPacks.length === change.packIdsBefore.size &&
          owner.ownedPacks.every(({ id }) => change.packIdsBefore.has(id));
        // A concurrent transfer or an uncertain commit can change ownership before recovery.
        const assigned = samePacks ? change.wasAssigned : owner.ownedPacks.length > 0;
        if ((await this.authProvider.hasRole(owner.externalAuthId, roleId)) !== assigned) {
          await this.authProvider.setRoleMembership(owner.externalAuthId, roleId, assigned);
        }
      }, transactionOptions);
    } catch (error) {
      this.logger.error(`Could not restore MANAGER role for user ${change.userId}: ${error}`);
    }
  }
}
