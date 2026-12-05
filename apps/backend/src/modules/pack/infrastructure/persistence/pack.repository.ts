import { prisma } from '@libs/database/prisma/prisma';
import { DateValueObject } from '@libs/ddd/date.value-object';
import { UUID } from '@libs/ddd/uuid.value-object';
import { EVENT_EMITTER } from '@libs/events/domain/event-emitter.di-tokens';
import { EventEmitterPort } from '@libs/events/domain/event-emitter.port';
import { PackEntity } from '@modules/pack/domain/pack.entity';
import { PackRepositoryPort } from '@modules/pack/domain/ports/pack.repository.port';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Pack } from '@prisma/client';

import { PackManagerRoleSync } from './pack-manager-role-sync';

const toEntity = (pack: Pack): PackEntity => {
  const { id, ownerId, archivedAt, lastControlDate, lastRescueFoldingDate, ...otherProps } = pack;
  return new PackEntity({
    id: new UUID({ uuid: id }),
    createdAt: DateValueObject.fromDate(pack.createdAt),
    props: {
      ownerId: new UUID({ uuid: ownerId }),
      archivedAt: archivedAt ? DateValueObject.fromDate(archivedAt) : null,
      lastControlDate: lastControlDate ? DateValueObject.fromDate(lastControlDate) : null,
      lastRescueFoldingDate: lastRescueFoldingDate
        ? DateValueObject.fromDate(lastRescueFoldingDate)
        : null,
      ...otherProps,
    },
  });
};

@Injectable()
export class PackRepository implements PackRepositoryPort {
  private readonly logger = new Logger(PackRepository.name);

  constructor(
    @Inject(EVENT_EMITTER)
    private readonly eventEmitter: EventEmitterPort,
    private readonly managerRoles: PackManagerRoleSync,
  ) {}

  async create(pack: PackEntity): Promise<void> {
    await this.managerRoles.save(pack, undefined, (tx) =>
      tx.pack.create({
        data: {
          id: pack.id.uuid,
          createdAt: pack.createdAt.value,
          label: pack.label,
          isArchived: pack.isArchived,
          archivedAt: pack.archivedAt?.value ?? null,
          flightsHours: pack.flightsHours ?? 0,
          flightsCount: pack.flightsCount ?? 0,
          description: pack.description ?? null,
          details: pack.details ?? null,
          lastControlDate: pack.lastControlDate?.value ?? null,
          lastRescueFoldingDate: pack.lastRescueFoldingDate?.value ?? null,
          order: pack.order,
          owner: {
            connect: { id: pack.ownerId.uuid },
          },
        },
      }),
    );

    await pack.publishEvents(this.eventEmitter);
    this.logger.log(`Pack created: ${pack.id.uuid}`);
  }

  async findAll(): Promise<PackEntity[]> {
    const packs = await prisma.pack.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return packs.map(toEntity);
  }

  async findById(id: UUID): Promise<PackEntity | null> {
    const pack = await prisma.pack.findUnique({
      where: { id: id.uuid },
    });
    if (!pack) {
      return null;
    }
    return toEntity(pack);
  }

  async update(pack: PackEntity, previousOwnerId: UUID): Promise<void> {
    await this.managerRoles.save(pack, previousOwnerId.uuid, (tx) =>
      tx.pack.update({
        where: { id: pack.id.uuid },
        data: {
          label: pack.label,
          isArchived: pack.isArchived,
          archivedAt: pack.archivedAt?.value ?? null,
          flightsHours: pack.flightsHours,
          flightsCount: pack.flightsCount,
          ownerId: previousOwnerId.equals(pack.ownerId) ? undefined : pack.ownerId.uuid,
          description: pack.description,
          details: pack.details,
          lastControlDate: pack.lastControlDate?.value ?? null,
          lastRescueFoldingDate: pack.lastRescueFoldingDate?.value ?? null,
        },
      }),
    );

    await pack.publishEvents(this.eventEmitter);
    this.logger.log(`Pack updated: ${pack.id.uuid}`);
  }

  async isPackOwnedByUser(packId: UUID, userId: UUID): Promise<boolean> {
    const pack = await prisma.pack.findUnique({
      where: { id: packId.uuid },
      select: { ownerId: true },
    });

    return pack?.ownerId === userId.uuid;
  }
}
