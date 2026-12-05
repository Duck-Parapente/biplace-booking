import { UUID } from '@libs/ddd/uuid.value-object';
import { MailClient } from '@libs/mail/mail.client';
import { participationLink } from 'shared';

import { ReservationEmailNotificationAdapter } from './reservation-email-notification.adapter';

jest.mock('uuid', () => ({ validate: jest.fn(() => true) }));

jest.mock('@libs/database/prisma/prisma', () => ({
  prisma: {
    reservation: {
      findUniqueOrThrow: jest.fn().mockResolvedValue({
        pack: { label: 'Pack biplace' },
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
