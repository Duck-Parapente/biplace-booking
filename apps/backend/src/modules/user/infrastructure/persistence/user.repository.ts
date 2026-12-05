import { prisma } from '@libs/database/prisma/prisma';
import { Email } from '@libs/ddd';
import { DateValueObject } from '@libs/ddd/date.value-object';
import { Integer } from '@libs/ddd/integer.value-object';
import { UUID, UuidProps } from '@libs/ddd/uuid.value-object';
import { EVENT_EMITTER } from '@libs/events/domain/event-emitter.di-tokens';
import { EventEmitterPort } from '@libs/events/domain/event-emitter.port';
import { UserChanges, UserRepositoryPort } from '@modules/user/domain/ports/user.repository.port';
import { UserEntity } from '@modules/user/domain/user.entity';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { User } from '@prisma/client';

const toEntity = (user: User): UserEntity => {
  const {
    id,
    email,
    externalAuthId,
    firstName,
    lastName,
    phoneNumber,
    address,
    city,
    currentScore,
  } = user;
  return new UserEntity({
    id: new UUID({ uuid: id }),
    createdAt: DateValueObject.fromDate(user.createdAt),
    props: {
      email: new Email({ email }),
      externalAuthId,
      firstName: firstName ?? undefined,
      lastName: lastName ?? undefined,
      phoneNumber: phoneNumber ?? undefined,
      address: address ?? undefined,
      city: city ?? undefined,
      currentScore: new Integer({ value: currentScore }),
      isActive: user.isActive,
      activeUntil: user.activeUntil ? DateValueObject.fromDate(user.activeUntil) : null,
    },
  });
};

@Injectable()
export class UserRepository implements UserRepositoryPort {
  private readonly logger = new Logger(UserRepository.name);

  constructor(
    @Inject(EVENT_EMITTER)
    private readonly eventEmitter: EventEmitterPort,
  ) {}

  async create(user: UserEntity): Promise<void> {
    await prisma.user.create({
      data: {
        id: user.id.uuid,
        createdAt: user.createdAt.value,
        currentScore: user.currentScore.value,
        email: user.email.email,
        externalAuthId: user.externalAuthId,
        isActive: user.isActive,
      },
    });

    await user.publishEvents(this.eventEmitter);
    this.logger.log(`User created: ${user.id.uuid}`);
  }

  async update(user: UserEntity, changes: UserChanges): Promise<UserEntity> {
    const updatedUser = await prisma.user.update({
      where: { id: user.id.uuid },
      data: {
        firstName: changes.firstName,
        lastName: changes.lastName,
        address: changes.address,
        city: changes.city,
        phoneNumber: changes.phoneNumber,
        currentScore: changes.currentScore?.value,
        isActive: changes.isActive,
        activeUntil: changes.activeUntil === null ? null : changes.activeUntil?.value,
      },
    });

    await user.publishEvents(this.eventEmitter);
    this.logger.log(`User updated: ${user.id.uuid}`);
    return toEntity(updatedUser);
  }

  async findById(userId: UuidProps): Promise<UserEntity | null> {
    const user = await prisma.user.findUnique({
      where: { id: userId.uuid },
    });
    if (!user) {
      return null;
    }
    return toEntity(user);
  }

  async findAll(): Promise<UserEntity[]> {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return users.map(toEntity);
  }

  async getTwelveMonthUserScore(userId: UuidProps): Promise<Integer> {
    const twelveMonthsAgo = new Date();
    twelveMonthsAgo.setFullYear(twelveMonthsAgo.getFullYear() - 1);

    const reservations = await prisma.reservation.findMany({
      where: {
        userId: userId.uuid,
        startingDate: {
          gte: twelveMonthsAgo,
        },
      },
      select: {
        manualCost: true,
        automaticCost: true,
      },
    });

    const total = reservations.reduce((sum, r) => {
      return sum + (r.manualCost ?? r.automaticCost ?? 0);
    }, 0);

    return new Integer({ value: total });
  }
}
