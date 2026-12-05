import { Integer } from '@libs/ddd/integer.value-object';
import { UUID } from '@libs/ddd/uuid.value-object';

import { UserEntity } from '../user.entity';
import { UpdateUserProps } from '../user.types';

export type UserChanges = UpdateUserProps & { currentScore?: Integer };

export interface UserRepositoryPort {
  create(user: UserEntity): Promise<void>;
  update(user: UserEntity, changes: UserChanges): Promise<UserEntity>;
  findById(userId: UUID): Promise<UserEntity | null>;
  getTwelveMonthUserScore(userId: UUID): Promise<Integer>;
  findAll(): Promise<UserEntity[]>;
}
