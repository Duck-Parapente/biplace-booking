import { UUID } from '@libs/ddd/uuid.value-object';
import { PackEntity } from '@modules/pack/domain/pack.entity';
import { PackRepositoryPort } from '@modules/pack/domain/ports/pack.repository.port';
import { PACK_REPOSITORY } from '@modules/pack/pack.di-tokens';
import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { UserRoles } from 'shared';

@Injectable()
export class GetPacksService {
  private readonly logger = new Logger(GetPacksService.name);

  constructor(
    @Inject(PACK_REPOSITORY)
    private readonly packRepository: PackRepositoryPort,
  ) {}

  async execute({ includeArchived = true } = {}): Promise<PackEntity[]> {
    const packs = await this.packRepository.findAll();
    return includeArchived ? packs : packs.filter((pack) => !pack.isArchived);
  }

  async ensurePacksAreActive(packIds: UUID[]): Promise<void> {
    for (const packId of packIds) {
      const pack = await this.packRepository.findById(packId);
      if (!pack || pack.isArchived) {
        throw new BadRequestException({
          label: 'Ce pack est archivé ou introuvable et ne peut plus être réservé.',
          message: `Pack ${packId.uuid} is archived or does not exist`,
        });
      }
    }
  }

  async isUserAllowedToManagePack(
    packId: UUID,
    userId: UUID,
    roles: UserRoles[],
  ): Promise<boolean> {
    if (roles.includes(UserRoles.ADMIN)) {
      return true;
    }

    if (roles.includes(UserRoles.MANAGER)) {
      return this.packRepository.isPackOwnedByUser(packId, userId);
    }

    return false;
  }
}
