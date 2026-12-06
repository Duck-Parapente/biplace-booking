import { getCurrentScores } from '@libs/database/helpers/current-scores';
import { prisma } from '@libs/database/prisma/prisma';
import { Email } from '@libs/ddd';
import { DateValueObject } from '@libs/ddd/date.value-object';
import { Integer } from '@libs/ddd/integer.value-object';
import { UUID, UuidProps } from '@libs/ddd/uuid.value-object';
import { EVENT_EMITTER } from '@libs/events/domain/event-emitter.di-tokens';
import { EventEmitterPort } from '@libs/events/domain/event-emitter.port';
import { UserRepositoryPort } from '@modules/user/domain/ports/user.repository.port';
import { UserEntity } from '@modules/user/domain/user.entity';
import { UpdateUserProps } from '@modules/user/domain/user.types';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { User } from '@prisma/client';

const toEntity = (user: User, currentScore: number): UserEntity => {
  const { id, email, externalAuthId, firstName, lastName, phoneNumber, address, city } = user;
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
        email: user.email.email,
        externalAuthId: user.externalAuthId,
        isActive: user.isActive,
      },
    });

    await user.publishEvents(this.eventEmitter);
    this.logger.log(`User created: ${user.id.uuid}`);
  }

  async update(user: UserEntity, changes: UpdateUserProps): Promise<UserEntity> {
    const updatedUser = await prisma.user.update({
      where: { id: user.id.uuid },
      data: {
        firstName: changes.firstName,
        lastName: changes.lastName,
        address: changes.address,
        city: changes.city,
        phoneNumber: changes.phoneNumber,
        isActive: changes.isActive,
        activeUntil: changes.activeUntil === null ? null : changes.activeUntil?.value,
      },
    });

    await user.publishEvents(this.eventEmitter);
    this.logger.log(`User updated: ${user.id.uuid}`);
    return this.withCurrentScore(updatedUser);
  }

  async findById(userId: UuidProps): Promise<UserEntity | null> {
    const user = await prisma.user.findUnique({
      where: { id: userId.uuid },
    });
    if (!user) {
      return null;
    }
    return this.withCurrentScore(user);
  }

  private async withCurrentScore(user: User): Promise<UserEntity> {
    const scores = await getCurrentScores([user.id]);
    return toEntity(user, scores.get(user.id) ?? 0);
  }

  async findAll(): Promise<UserEntity[]> {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
    });
    const scores = await getCurrentScores(users.map((user) => user.id));
    return users.map((user) => toEntity(user, scores.get(user.id) ?? 0));
  }
}
