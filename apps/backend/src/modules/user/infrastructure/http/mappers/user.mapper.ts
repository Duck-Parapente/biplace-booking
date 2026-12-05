import { UserEntity } from '@modules/user/domain/user.entity';
import { UserDto } from 'shared';

export function mapUserToDto(user: UserEntity): UserDto {
  return {
    id: user.id.uuid,
    email: user.email.email,
    externalAuthId: user.externalAuthId,
    firstName: user.firstName ?? '',
    lastName: user.lastName ?? '',
    address: user.address ?? '',
    city: user.city ?? '',
    phoneNumber: user.phoneNumber ?? '',
    currentScore: user.currentScore.value,
    createdAt: user.createdAt.value.toISOString(),
    isActive: user.isActive,
    activeUntil: user.activeUntil ? user.activeUntil.value.toISOString() : null,
  };
}
