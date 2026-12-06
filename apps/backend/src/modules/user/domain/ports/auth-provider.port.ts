import { Email } from '@libs/ddd';

export interface AuthProviderPort {
  findOrCreate(email: Email): Promise<string>;
  hasManagerRole(externalAuthId: string): Promise<boolean>;
  setManagerRole(externalAuthId: string, assigned: boolean): Promise<void>;
}
