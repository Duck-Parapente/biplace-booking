import { envKeys } from '@libs/config/env.constants';
import { prisma } from '@libs/database/prisma/prisma';
import { PackCreatedDomainEvent } from '@modules/pack/domain/events/pack-created.domain-event';
import { PackUpdatedDomainEvent } from '@modules/pack/domain/events/pack-updated.domain-event';
import { AuthProviderPort } from '@modules/user/domain/ports/auth-provider.port';
import { AUTH_PROVIDER } from '@modules/user/user.di-tokens';
import { Inject, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventsHandler, IEventHandler } from '@nestjs/cqrs';

const PRODUCTION_MANAGER_ROLE_ID = 'rol_eIkxiAbUeANNczhn';

@EventsHandler(PackCreatedDomainEvent, PackUpdatedDomainEvent)
export class PackManagerRoleSync implements IEventHandler, OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(PackManagerRoleSync.name);
  private readonly roleId: string | undefined;
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    config: ConfigService,
    @Inject(AUTH_PROVIDER) private readonly authProvider: AuthProviderPort,
  ) {
    this.roleId =
      config.get<string>(envKeys.auth0ManagerRoleId) ??
      (config.get<string>(envKeys.env) === 'prod' ? PRODUCTION_MANAGER_ROLE_ID : undefined);
  }

  onApplicationBootstrap(): void {
    if (this.roleId) {
      this.timer = setInterval(() => void this.syncPending(), 60_000).unref();
      void this.syncPending();
    }
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  async handle(event: PackCreatedDomainEvent | PackUpdatedDomainEvent): Promise<void> {
    if (event instanceof PackCreatedDomainEvent || event.updates.ownerId) {
      await this.syncPending();
    }
  }

  async syncPending(): Promise<void> {
    if (!this.roleId || this.running) return;
    this.running = true;
    try {
      const users = await prisma.user.findMany({
        where: { packManagerRoleSyncPending: true },
        select: { id: true },
      });
      for (const { id } of users) {
        try {
          await this.syncUser(id, this.roleId);
        } catch (error) {
          this.logger.error(`Failed to sync MANAGER role for user ${id}: ${error}`);
        }
      }
    } catch (error) {
      this.logger.error(`Failed to read pending pack manager role changes: ${error}`);
    } finally {
      this.running = false;
    }
  }

  private async syncUser(id: string, roleId: string): Promise<void> {
    await prisma.$transaction(
      async (tx) => {
        // Serialize Auth0 changes for this user, including across backend instances.
        const [user] = await tx.$queryRaw<{ externalAuthId: string }[]>`
          SELECT "externalAuthId" FROM "User"
          WHERE id = ${id} AND "packManagerRoleSyncPending"
          FOR NO KEY UPDATE SKIP LOCKED
        `;
        if (!user) return;

        const pack = await tx.pack.findFirst({ where: { ownerId: id }, select: { id: true } });
        await this.authProvider.setRoleMembership(user.externalAuthId, roleId, pack !== null);
        await tx.user.update({ where: { id }, data: { packManagerRoleSyncPending: false } });
      },
      { timeout: 15_000 },
    );
  }
}
