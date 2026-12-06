import { getCurrentScores } from '@libs/database/helpers/current-scores';
import { DateValueObject } from '@libs/ddd/date.value-object';
import { Integer } from '@libs/ddd/integer.value-object';
import { UUID } from '@libs/ddd/uuid.value-object';
import { mapReservationWishWithHistoryToDto } from '@modules/reservation/infrastructure/http/mappers/reservation-history.mapper';
import { FlightLogRepository } from '@modules/reservation/infrastructure/persistence/flight-log.repository';
import { ReservationWishRepository } from '@modules/reservation/infrastructure/persistence/reservation-wish.repository';
import { ReservationRepository } from '@modules/reservation/infrastructure/persistence/reservation.repository';
import { ConflictException, ForbiddenException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { reservationCostShare } from 'shared';

let mockDb: PrismaClient;
jest.mock('@libs/database/prisma/prisma', () => ({
  get prisma() {
    return mockDb;
  },
}));
jest.mock('uuid', () => ({ validate: jest.fn(() => true) }));

it.each([50, -50, 0, 1, 24])('preserves the total of %i Coins at every group size', (total) => {
  for (const size of [1, 2, 3]) {
    const shares = Array.from({ length: size }, (_, i) => reservationCostShare(total, size, i));
    expect(shares.reduce((sum, n) => sum + n, 0)).toBe(total);
    expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(1);
  }
});

const postgres = process.env.TEST_DATABASE_URL ? describe : describe.skip;
postgres('shared flight day on PostgreSQL', () => {
  const events = { logDomainEvent: jest.fn() };
  const logs = new FlightLogRepository(events);
  const reservations = new ReservationRepository(events);
  const wishes = new ReservationWishRepository(events);
  const pilots = Array.from({ length: 4 }, () => UUID.random().uuid);
  const [holder, second, third, fourth] = pilots;
  const pack = UUID.random();
  const day = DateValueObject.todayInParis();
  const wishId = UUID.random().uuid;
  const id = UUID.random().uuid;
  const closing = { metadata: {}, shouldWarnPackOwner: false };
  const entry = { flightsCount: 2, flightTimeMinutes: 45 };
  const base = {
    packId: pack.uuid,
    userId: holder,
    createdAt: day.value,
    startingDate: day.value,
    endingDate: day.startOfDayInUTC(1).value,
    status: 'CONFIRMED' as const,
    context: 'TRAINING' as const,
  };

  beforeAll(async () => {
    mockDb = new PrismaClient({ datasourceUrl: process.env.TEST_DATABASE_URL });
    await mockDb.user.createMany({
      data: pilots.map((id) => ({
        id,
        email: id + '@example.test',
        externalAuthId: id,
        isActive: true,
        createdAt: new Date(),
      })),
    });
    await mockDb.pack.create({
      data: {
        id: pack.uuid,
        ownerId: holder,
        label: 'Test participation',
        order: 0,
        flightsCount: 0,
        flightsHours: 0,
        createdAt: day.value,
        lastControlDate: day.value,
      },
    });
    await mockDb.reservationWish.create({
      data: {
        id: wishId,
        userId: holder,
        createdAt: day.value,
        startingDate: day.value,
        endingDate: base.endingDate,
        status: 'CONFIRMED',
        packChoices: { create: { packId: pack.uuid, order: 0 } },
      },
    });
    await mockDb.reservation.create({ data: { ...base, id, reservationWishId: wishId } });
  });

  afterAll(async () => {
    await mockDb.flightLog.deleteMany({ where: { reservation: { packId: pack.uuid } } });
    await mockDb.reservation.deleteMany({ where: { packId: pack.uuid } });
    await mockDb.reservationWish.deleteMany({ where: { id: wishId } });
    await mockDb.pack.deleteMany({ where: { id: pack.uuid } });
    await mockDb.user.deleteMany({ where: { id: { in: pilots } } });
    await mockDb.$disconnect();
  });

  it('shares one booking, accepts late claims and totals each pilot’s entries exactly once', async () => {
    await expect(logs.getParticipation(id)).resolves.toMatchObject({
      estimated: true,
      totalCost: 24,
    });
    await expect(logs.saveLog(id, fourth, UUID.random().uuid, entry)).rejects.toThrow(
      ForbiddenException,
    );
    await Promise.all([logs.claim(id, second), logs.claim(id, second), logs.claim(id, holder)]);
    const logId = UUID.random().uuid;
    await Promise.all([
      logs.saveLog(id, second, logId, entry),
      logs.saveLog(id, second, logId, entry),
    ]);
    await expect(logs.saveLog(id, holder, logId, entry)).rejects.toThrow(ForbiddenException);
    await logs.saveLog(id, second, logId, { flightsCount: 1, flightTimeMinutes: 20 });
    await logs.saveLog(id, second, UUID.random().uuid, entry);
    const closes = await Promise.allSettled([
      logs.close(id, { ...closing, lastLog: entry }),
      logs.close(id, { ...closing, lastLog: entry }),
    ]);
    expect(closes.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(events.logDomainEvent).toHaveBeenCalledTimes(1);
    expect(events.logDomainEvent.mock.calls[0][0].flightLog.flightTimeMinutes.value).toBe(110);
    expect((await logs.getParticipation(id)).flightLogs).toHaveLength(3);
    await expect(getCurrentScores([second])).resolves.toEqual(new Map([[second, 12]]));

    const claims = await Promise.allSettled([logs.claim(id, third), logs.claim(id, fourth)]);
    expect(claims.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const details = await logs.getParticipation(id);
    expect(details.pilotIds.slice(0, 2)).toEqual([holder, second]);
    expect(details.pilotIds).toHaveLength(3);
    const latePilot = details.pilotIds[2];
    await logs.saveLog(id, latePilot, UUID.random().uuid, {
      flightsCount: 0,
      flightTimeMinutes: 5,
    });
    const reservation = (await reservations.findById(new UUID({ uuid: id })))!;
    await reservations.updateManualCost(
      reservation.updateManualCost(new Integer({ value: 50 }), {}),
    );
    await expect(getCurrentScores(pilots)).resolves.toEqual(
      new Map([
        [holder, 17],
        [second, 17],
        [latePilot, 16],
      ]),
    );
    const myWishes = await wishes.findAllWithHistoryForUser(new UUID({ uuid: second }));
    expect(myWishes.map(mapReservationWishWithHistoryToDto)[0]).toMatchObject({
      isCancelable: false,
      reservation: { id, isParticipant: true, cost: 17, isClosable: false, isCancelable: false },
    });
    const packLogs = await reservations.findAllReservationsByPackId(pack);
    expect(packLogs.packReservations.find((r) => r.id.uuid === id)?.participantIds).toEqual([
      second,
      latePilot,
    ]);
    expect(packLogs.totalFlightsCount.value).toBe(5);
    expect(packLogs.totalFlightsMinutes.value).toBe(115);
    expect(packLogs.flightsMinutesSinceLastControlDate?.value).toBe(115);
    const planning = await reservations.findConfirmedAndClosedReservationsByDateRange(
      day,
      day.startOfDayInUTC(1),
    );
    expect(planning.filter((r) => r.id.uuid === id)).toHaveLength(1);
    expect(planning.find((r) => r.id.uuid === id)?.participantIds).toEqual([second, latePilot]);
  });

  it('closes a solo day with no flights and keeps existing flight time when a manager cancels another day', async () => {
    const solo = UUID.random().uuid;
    const cancelled = UUID.random();
    await mockDb.reservation.createMany({
      data: [solo, cancelled.uuid].map((id) => ({ ...base, id })),
    });
    await logs.close(solo, closing);
    await expect(logs.getParticipation(solo)).resolves.toMatchObject({
      estimated: false,
      totalCost: 24,
      flightLogs: [],
    });
    const before = await reservations.findAllReservationsByPackId(pack);
    await logs.saveLog(cancelled.uuid, holder, UUID.random().uuid, entry);
    const reservation = (await reservations.findById(cancelled))!;
    await reservations.cancel(reservation.cancel({}));
    const after = await reservations.findAllReservationsByPackId(pack);
    expect(after.totalFlightsMinutes.value - before.totalFlightsMinutes.value).toBe(45);
    expect(
      after.flightsMinutesSinceLastControlDate!.value -
        before.flightsMinutesSinceLastControlDate!.value,
    ).toBe(45);
    await expect(logs.claim(cancelled.uuid, second)).rejects.toThrow(ConflictException);
  });

  it('rejects claims on a future, cancelled or holderless reservation', async () => {
    for (const overrides of [
      { startingDate: day.startOfDayInUTC(1).value, endingDate: day.startOfDayInUTC(2).value },
      { status: 'CANCELLED' as const },
      { userId: null },
    ]) {
      const other = UUID.random().uuid;
      await mockDb.reservation.create({ data: { ...base, id: other, ...overrides } });
      await expect(logs.claim(other, second)).rejects.toThrow(ConflictException);
      await expect(logs.saveLog(other, holder, UUID.random().uuid, entry)).rejects.toThrow(
        ConflictException,
      );
    }
  });
});
