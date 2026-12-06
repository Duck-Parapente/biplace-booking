import { getCurrentScores } from '@libs/database/helpers/current-scores';
import { DateValueObject } from '@libs/ddd/date.value-object';
import { UUID } from '@libs/ddd/uuid.value-object';
import { ReservationWishRepository } from '@modules/reservation/infrastructure/persistence/reservation-wish.repository';
import { UserRepository } from '@modules/user/infrastructure/persistence/user.repository';
import { AttributionExplanationHtmlDomainService } from '@modules/validation-engine/domain/attribution-explanation-html.domain-service';
import { AttributionDomainService } from '@modules/validation-engine/domain/attribution.domain-service';
import { Prisma, PrismaClient } from '@prisma/client';

let mockDb: Prisma.TransactionClient;
jest.mock('@libs/database/prisma/prisma', () => ({
  get prisma() {
    return mockDb;
  },
}));
jest.mock('uuid', () => ({ validate: jest.fn(() => true) }));

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('advances the score window at Paris midnight, including across a leap year', async () => {
  const query = jest.fn().mockResolvedValue([]);
  mockDb = { reservation: { findMany: query } } as unknown as Prisma.TransactionClient;
  jest.useFakeTimers({ now: new Date('2025-02-27T22:59:59Z') });

  await getCurrentScores([]);
  expect(query).not.toHaveBeenCalled();
  await getCurrentScores(['alice']);
  expect(query.mock.lastCall?.[0].where.startingDate.gte).toEqual(new Date('2024-02-29T00:00:00Z'));

  jest.advanceTimersByTime(1000);
  await getCurrentScores(['alice']);
  expect(query.mock.lastCall?.[0].where.startingDate.gte).toEqual(new Date('2024-03-01T00:00:00Z'));
});

// Run against a migrated PostgreSQL test database. All fixtures are rolled back.
const postgresTest = process.env.TEST_DATABASE_URL ? it : it.skip;
postgresTest('expires the same Coins in the profile, contacts and next attribution', async () => {
  const db = new PrismaClient({ datasourceUrl: process.env.TEST_DATABASE_URL });
  const rollback = new Error('roll back score fixtures');
  const events = { logDomainEvent: jest.fn() };
  const users = new UserRepository(events);
  const wishes = new ReservationWishRepository(events);
  const alice = UUID.random();
  const bob = UUID.random();
  const newcomer = UUID.random();
  const pack = { id: UUID.random(), label: 'Duo' };
  const flightDay = DateValueObject.fromDateString('2025-03-03');
  const today = jest.spyOn(DateValueObject, 'todayInParis');

  try {
    await expect(
      db.$transaction(async (tx) => {
        mockDb = tx;
        for (const id of [alice, bob, newcomer]) {
          await tx.user.create({
            data: {
              id: id.uuid,
              email: id.uuid + '@example.test',
              externalAuthId: id.uuid,
              isActive: true,
              createdAt: new Date(),
            },
          });
        }
        await tx.pack.create({
          data: {
            id: pack.id.uuid,
            label: pack.label,
            ownerId: alice.uuid,
            flightsCount: 0,
            flightsHours: 0,
            order: 0,
            createdAt: new Date(),
          },
        });
        const reservation = (
          userId: UUID,
          day: string,
          automaticCost: number,
          manualCost: number | null = null,
        ) => ({
          id: UUID.random().uuid,
          packId: pack.id.uuid,
          userId: userId.uuid,
          startingDate: new Date(day),
          endingDate: DateValueObject.fromDateString(day).startOfDayInUTC(1).value,
          context: 'CLASSIC' as const,
          status: 'CLOSED' as const,
          createdAt: new Date(day),
          automaticCost,
          manualCost,
        });
        await tx.reservation.createMany({
          data: [
            reservation(alice, '2024-02-29', 80),
            reservation(alice, '2025-01-01', 24, 15),
            reservation(alice, '2025-01-02', 24, 0),
            { ...reservation(alice, '2025-03-04', 5), status: 'CANCELLED' },
            reservation(bob, '2025-01-03', 40),
          ],
        });
        const aliceWish = UUID.random();
        for (const [pilot, wishId, status] of [
          [alice, aliceWish, 'REFUSED'],
          [bob, UUID.random(), 'PENDING'],
        ] as const) {
          await tx.reservationWish.create({
            data: {
              id: wishId.uuid,
              userId: pilot.uuid,
              createdAt: new Date('2025-02-27'),
              startingDate: flightDay.value,
              endingDate: flightDay.startOfDayInUTC(1).value,
              status,
              packChoices: { create: { packId: pack.id.uuid, order: 0 } },
            },
          });
        }

        today.mockReturnValue(DateValueObject.fromDateString('2025-02-27'));
        const oldProfile = await users.findById(alice);
        expect(oldProfile?.currentScore.value).toBe(100);
        const firstPass = await wishes.findPendingAndRefusedByStartingDate(flightDay);
        expect(firstPass.find((wish) => wish.id.equals(aliceWish))?.user.currentScore).toBe(100);

        today.mockReturnValue(DateValueObject.fromDateString('2025-02-28'));
        expect((await users.findById(alice))?.currentScore.value).toBe(20);
        expect((await users.update(oldProfile!, { firstName: 'Alice' })).currentScore.value).toBe(
          20,
        );
        const contacts = await users.findAll();
        expect(contacts.find((user) => user.id.equals(alice))?.currentScore.value).toBe(20);
        expect(contacts.find((user) => user.id.equals(newcomer))?.currentScore.value).toBe(0);

        const candidates = await wishes.findPendingAndRefusedByStartingDate(flightDay);
        const input = {
          availablePacks: [pack],
          reservationWishes: candidates.filter((wish) =>
            wish.packChoices.some((p) => p.id.equals(pack.id)),
          ),
        };
        expect(
          input.reservationWishes.map((wish) => wish.user.currentScore).sort((a, b) => a - b),
        ).toEqual([20, 40]);
        const attributions = new AttributionDomainService().getAttributions(input);
        expect(attributions).toEqual([{ reservationWishId: aliceWish, assignedPackId: pack.id }]);
        const table = new AttributionExplanationHtmlDomainService().generateHtmlTable(
          [pack],
          input,
          attributions,
        );
        expect(table).toContain('>20</td>');
        expect(table).toContain('>40</td>');
        throw rollback;
      }),
    ).rejects.toBe(rollback);
  } finally {
    await db.$disconnect();
  }
});
