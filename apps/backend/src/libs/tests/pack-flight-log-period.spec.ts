import { UUID } from '@libs/ddd/uuid.value-object';
import { ReservationRepository } from '@modules/reservation/infrastructure/persistence/reservation.repository';

const mockFindPack = jest.fn();
jest.mock('@libs/database/prisma/prisma', () => ({
  prisma: {
    pack: { findUniqueOrThrow: () => mockFindPack() },
    reservation: {
      findMany: async () =>
        ['2026-02-28', '2026-03-01', '2026-03-02'].map((day) => ({
          id: 'bb228c62-e78a-4246-8ca1-ee2e8a55e707',
          startingDate: new Date(day),
          endingDate: new Date(day),
          status: 'CLOSED',
          manualCost: null,
          automaticCost: null,
          participants: [],
          flightLogs: [{ flightsCount: 1, flightsMinutes: 45 }],
        })),
    },
  },
}));
jest.mock('uuid', () => ({ validate: jest.fn(() => true) }));

it.each([
  ['2025-01-28', 90],
  ['2026-03-01', 90],
  ['2026-03-02', 45],
  ['2026-03-03', 0],
  [null, null],
] as const)('counts recorded minutes for a last control on %s', async (control, expected) => {
  mockFindPack.mockResolvedValue({
    flightsHours: 75,
    flightsCount: 20,
    owner: { firstName: 'Responsable' },
    lastControlDate: control && new Date(control),
  });
  const repository = new ReservationRepository({ logDomainEvent: jest.fn() });
  const pack = await repository.findAllReservationsByPackId(UUID.random());

  expect(pack.flightsMinutesSinceLastControlDate?.value ?? null).toBe(expected);
  expect(pack.totalFlightsMinutes.value).toBe(75 * 60 + 3 * 45);
});
