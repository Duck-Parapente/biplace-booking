import { UUID } from '@libs/ddd/uuid.value-object';
import { MailClient } from '@libs/mail/mail.client';
import { participationLink } from 'shared';

import { ReservationEmailNotificationAdapter } from './reservation-email-notification.adapter';

jest.mock('uuid', () => ({ validate: jest.fn(() => true) }));

jest.mock('@libs/database/prisma/prisma', () => ({
  prisma: {
    reservation: {
      findUniqueOrThrow: jest.fn().mockResolvedValue({
        pack: { id: 'pack-id', label: 'Pack biplace' },
        user: { firstName: 'Camille', email: 'pilote@example.com' },
        startingDate: new Date('2026-12-05T12:00:00Z'),
      }),
    },
    user: {
      findUnique: jest.fn().mockResolvedValue({ firstName: 'Alex', lastName: 'Martin' }),
    },
  },
}));

describe('ReservationEmailNotificationAdapter', () => {
  const reservationId = UUID.empty();
  const sendTemplate = jest.fn();
  const adapter = new ReservationEmailNotificationAdapter({
    sendTemplate,
  } as unknown as MailClient);

  const previousUrl = process.env.FRONTEND_URL;
  beforeAll(() => {
    process.env.FRONTEND_URL = 'https://club.example';
  });
  afterAll(() => {
    if (previousUrl === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = previousUrl;
  });

  beforeEach(() => {
    sendTemplate.mockClear();
  });

  it.each([
    {
      source: 'une réservation créée par un responsable',
      initiatedBy: UUID.random(),
      initiatorName: 'Alex Martin',
      explanationTable: '',
    },
    {
      source: 'l’attribution automatique',
      initiatedBy: undefined,
      initiatorName: "l'attribution automatique",
      explanationTable: '<table></table>',
    },
  ])(
    'transmet le lien HelloAsso dans la confirmation après $source',
    async ({ initiatedBy, initiatorName, explanationTable }) => {
      await adapter.notifyReservationCreated(reservationId, explanationTable, initiatedBy);

      expect(sendTemplate).toHaveBeenCalledWith({
        to: 'pilote@example.com',
        template: 'reservation_confirmed',
        variables: expect.objectContaining({
          initiatorName,
          explanationTable,
          passengerContributionUrl: participationLink,
          packInfoUrl: `https://club.example/infos-packs?packId=pack-id&reservationId=${reservationId.uuid}`,
        }),
      });
    },
  );

  it('ne transmet pas le lien HelloAsso dans le mail d’annulation', async () => {
    await adapter.notifyReservationCancelled(reservationId);

    expect(sendTemplate).toHaveBeenCalledWith(
      expect.objectContaining({
        template: 'reservation_cancelled',
      }),
    );
    expect(sendTemplate.mock.calls[0][0].variables).not.toHaveProperty('passengerContributionUrl');
  });
});
