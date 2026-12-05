import { ConfigService } from '@nestjs/config';
import { ManagementClient } from 'auth0';

import { AuthProviderAdapter } from './auth-provider.adapter';

jest.mock('auth0', () => ({ ManagementClient: jest.fn() }));

describe('pack manager role membership in Auth0', () => {
  const roles = { list: jest.fn(), assign: jest.fn(), delete: jest.fn() };
  const externalAuthId = 'auth0|pilot';
  const roleId = 'rol_manager';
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

  it.each([
    { assigned: true, present: false, write: 'assign' },
    { assigned: false, present: true, write: 'delete' },
    { assigned: true, present: true, write: undefined },
    { assigned: false, present: false, write: undefined },
  ] as const)(
    'sets membership to $assigned when present=$present',
    async ({ assigned, present, write }) => {
      roles.list.mockResolvedValue(
        (async function* () {
          yield { id: 'rol_admin' };
          if (present) yield { id: roleId };
        })(),
      );

      await adapter.setRoleMembership(externalAuthId, roleId, assigned);

      expect(roles.list).toHaveBeenCalledWith(externalAuthId, {}, expect.anything());
      for (const method of ['assign', 'delete'] as const) {
        if (method === write) {
          expect(roles[method]).toHaveBeenCalledWith(
            externalAuthId,
            { roles: [roleId] },
            expect.anything(),
          );
        } else {
          expect(roles[method]).not.toHaveBeenCalled();
        }
      }
    },
  );

  it('propagates Auth0 errors so the change stays pending', async () => {
    roles.list.mockRejectedValue(new Error('Auth0 unavailable'));
    await expect(adapter.setRoleMembership(externalAuthId, roleId, true)).rejects.toThrow(
      'Auth0 unavailable',
    );
    expect(roles.assign).not.toHaveBeenCalled();
    expect(roles.delete).not.toHaveBeenCalled();
  });
});
