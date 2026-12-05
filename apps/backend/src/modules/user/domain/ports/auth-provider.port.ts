import { Email } from '@libs/ddd';

export interface AuthProviderPort {
  findOrCreate(email: Email): Promise<string>;
  setRoleMembership(externalAuthId: string, roleId: string, assigned: boolean): Promise<void>;
}
