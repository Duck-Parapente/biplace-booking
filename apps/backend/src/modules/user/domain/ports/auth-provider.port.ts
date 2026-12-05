import { Email } from '@libs/ddd';

export interface AuthProviderPort {
  findOrCreate(email: Email): Promise<string>;
  hasRole(externalAuthId: string, roleId: string): Promise<boolean>;
  setRoleMembership(externalAuthId: string, roleId: string, assigned: boolean): Promise<void>;
}
