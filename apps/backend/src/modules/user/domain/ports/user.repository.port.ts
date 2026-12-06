import { UUID } from '@libs/ddd/uuid.value-object';

import { UserEntity } from '../user.entity';
import { UpdateUserProps } from '../user.types';

export interface UserRepositoryPort {
  create(user: UserEntity): Promise<void>;
  update(user: UserEntity, changes: UpdateUserProps): Promise<UserEntity>;
  findById(userId: UUID): Promise<UserEntity | null>;
  findAll(): Promise<UserEntity[]>;
}
