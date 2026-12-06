import { getCurrentScores } from '@libs/database/helpers/current-scores';
import { DateValueObject } from '@libs/ddd/date.value-object';
import { Integer } from '@libs/ddd/integer.value-object';
import { UUID } from '@libs/ddd/uuid.value-object';
import { MailClient } from '@libs/mail/mail.client';
import { ReservationEmailNotificationAdapter } from '@modules/reservation/infrastructure/adapters/reservation-email-notification.adapter';
import { ReservationParticipationHttpController } from '@modules/reservation/infrastructure/http/controllers/reservation-participation.http.controller';
import { mapReservationWishWithHistoryToDto } from '@modules/reservation/infrastructure/http/mappers/reservation-history.mapper';
import { mapPackReservationsToDto } from '@modules/reservation/infrastructure/http/mappers/reservation.mapper';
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
  const mail = { sendEmail: jest.fn().mockResolvedValue(undefined) };
  const api = new ReservationParticipationHttpController(
    logs,
    new ReservationEmailNotificationAdapter(mail as unknown as MailClient),
  );
  const asPilot = (id: string) => ({
    user: { id: new UUID({ uuid: id }), roles: [], isActive: true },
  });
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
    const input = { ...entry, packNote: 'Suspente à vérifier', shouldWarnPackOwner: true };
    await Promise.all([
      api.saveLog(id, logId, asPilot(second), input),
      api.saveLog(id, logId, asPilot(second), input),
    ]);
    expect(mail.sendEmail).toHaveBeenCalledTimes(1);
    expect(mail.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: holder + '@example.test',
        text: expect.stringContaining(input.packNote),
      }),
    );
    expect((await logs.getParticipation(id)).flightLogs[0].publicComment).toBe(input.packNote);
    const openDay = (await reservations.findAllReservationsByPackId(pack)).packReservations.find(
      (r) => r.id.uuid === id,
    );
    expect(openDay?.sharedCost).toEqual({ totalCost: 24, estimated: true });
    await expect(logs.saveLog(id, holder, UUID.random().uuid, entry)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      logs.saveLog(id, second, logId, { ...input, flightTimeMinutes: 20 }),
    ).rejects.toThrow(ConflictException);
    await expect(
      logs.saveLog(id, second, logId, { ...input, packNote: 'Autre note' }),
    ).rejects.toThrow(ConflictException);
    await expect(logs.saveLog(id, second, UUID.random().uuid, input)).rejects.toThrow(
      ConflictException,
    );
    const closes = await Promise.allSettled([
      logs.close(id, { ...closing, lastLog: entry }),
      logs.close(id, { ...closing, lastLog: entry }),
    ]);
    expect(closes.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(events.logDomainEvent).toHaveBeenCalledTimes(1);
    expect(events.logDomainEvent.mock.calls[0][0].flightLog.flightTimeMinutes.value).toBe(90);
    expect((await logs.getParticipation(id)).flightLogs).toHaveLength(2);
    await expect(getCurrentScores([second])).resolves.toEqual(new Map([[second, 12]]));

    const claims = await Promise.allSettled([logs.claim(id, third), logs.claim(id, fourth)]);
    expect(claims.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const details = await logs.getParticipation(id);
    expect(details.pilotIds.slice(0, 2)).toEqual([holder, second]);
    expect(details.pilotIds).toHaveLength(3);
    const latePilot = details.pilotIds[2];
    const lateEntry = { flightsCount: 0, flightTimeMinutes: 5 };
    const lateSubmissions = await Promise.allSettled(
      [UUID.random(), UUID.random()].map((key) =>
        api.saveLog(id, key.uuid, asPilot(latePilot), lateEntry),
      ),
    );
    expect(lateSubmissions.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(mail.sendEmail).toHaveBeenCalledTimes(1);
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
    expect(myWishes).toEqual([]);
    const ownWishes = await wishes.findAllWithHistoryForUser(new UUID({ uuid: holder }));
    expect(ownWishes.map(mapReservationWishWithHistoryToDto)[0].reservation).toMatchObject({
      id,
      cost: 17,
    });
    const packLogs = await reservations.findAllReservationsByPackId(pack);
    expect(packLogs.packReservations.find((r) => r.id.uuid === id)?.participantIds).toEqual([
      second,
      latePilot,
    ]);
    expect(packLogs.packReservations.find((r) => r.id.uuid === id)?.sharedCost).toEqual({
      totalCost: 50,
      estimated: false,
    });
    const costFor = (viewerId: string) =>
      mapPackReservationsToDto(packLogs, viewerId).reservations.find((r) => r.id === id)
        ?.sharedCost;
    for (const viewer of [holder, second, latePilot]) {
      expect(costFor(viewer)).toEqual({ totalCost: 50, estimated: false });
    }
    expect(costFor(latePilot === fourth ? third : fourth)).toBeUndefined();
    expect(packLogs.totalFlightsCount.value).toBe(4);
    expect(packLogs.totalFlightsMinutes.value).toBe(95);
    expect(packLogs.flightsMinutesSinceLastControlDate?.value).toBe(95);
    const planning = await reservations.findConfirmedAndClosedReservationsByDateRange(
      day,
      day.startOfDayInUTC(1),
    );
    expect(planning.filter((r) => r.id.uuid === id)).toHaveLength(1);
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
    await logs.claim(cancelled.uuid, second);
    await logs.saveLog(cancelled.uuid, second, UUID.random().uuid, entry);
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

  it('keeps historical entries and allows the holder to close without another entry', async () => {
    const historical = UUID.random().uuid;
    await mockDb.reservation.create({ data: { ...base, id: historical } });
    await mockDb.flightLog.createMany({
      data: [1, 2].map((n) => ({
        id: UUID.random().uuid,
        reservationId: historical,
        pilotId: holder,
        createdAt: new Date(),
        flightsCount: n,
        flightsMinutes: n,
      })),
    });
    await expect(logs.close(historical, { ...closing, lastLog: entry })).rejects.toThrow(
      ConflictException,
    );
    await logs.close(historical, closing);
    expect((await logs.getParticipation(historical)).flightLogs).toHaveLength(2);
  });

  it('reports an email failure while keeping the submitted observation', async () => {
    const reservation = UUID.random().uuid;
    await mockDb.reservation.create({ data: { ...base, id: reservation } });
    await logs.claim(reservation, second);
    mail.sendEmail.mockRejectedValueOnce(new Error('unavailable'));
    const result = await api.saveLog(reservation, UUID.random().uuid, asPilot(second), {
      ...entry,
      shouldWarnPackOwner: true,
      packNote: 'Contrôler la sellette',
    });
    expect(result).toEqual({ saved: true, notificationFailed: true });
    expect((await logs.getParticipation(reservation)).flightLogs[0].publicComment).toBe(
      'Contrôler la sellette',
    );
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
