import { ConfigService } from '@nestjs/config';
import { ManagementClient } from 'auth0';

import { AuthProviderAdapter } from './auth-provider.adapter';

jest.mock('auth0', () => ({ ManagementClient: jest.fn() }));

describe('pack manager role membership in Auth0', () => {
  const roles = { list: jest.fn(), assign: jest.fn(), delete: jest.fn() };
  const externalAuthId = 'auth0|pilot';
  const managerRoleId = 'rol_eIkxiAbUeANNczhn';
  let adapter: AuthProviderAdapter;

  beforeEach(() => {
    jest.resetAllMocks();
    jest
      .mocked(ManagementClient)
      .mockImplementation(() => ({ users: { roles } }) as unknown as ManagementClient);
    adapter = new AuthProviderAdapter(
      new ConfigService({
        AUTH0_DOMAIN: 'test.invalid',
        AUTH0_MANAGEMENT_CLIENT_ID: 'test',
        AUTH0_MANAGEMENT_CLIENT_SECRET: 'test',
      }),
    );
  });

  it.each([true, false])('reads membership across role pages (present=%s)', async (present) => {
    roles.list.mockResolvedValue(
      (async function* () {
        yield { id: 'rol_KNl56Wx35gvKqHyL' };
        if (present) yield { id: managerRoleId };
      })(),
    );
    await expect(adapter.hasManagerRole(externalAuthId)).resolves.toBe(present);
    expect(roles.list).toHaveBeenCalledWith(externalAuthId, {}, expect.anything());
  });

  it.each([true, false])('updates only the MANAGER role (assigned=%s)', async (assigned) => {
    await adapter.setManagerRole(externalAuthId, assigned);
    const write = assigned ? roles.assign : roles.delete;
    expect(write).toHaveBeenCalledWith(
      externalAuthId,
      { roles: [managerRoleId] },
      expect.anything(),
    );
  });
});
