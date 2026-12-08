import { DateValueObject } from '@libs/ddd/date.value-object';
import { UUID } from '@libs/ddd/uuid.value-object';
import { NotifyPackHandoversService } from '@modules/reservation/application/services/notify-pack-handovers.service';
import { PackHandoverNotice } from '@modules/reservation/domain/ports/pack-handover.port';
import { ReservationNotificationPort } from '@modules/reservation/domain/ports/reservation-notification.port';
import { PackHandoverRepository } from '@modules/reservation/infrastructure/persistence/pack-handover.repository';
import { ReservationRepository } from '@modules/reservation/infrastructure/persistence/reservation.repository';
import { PrismaClient, ReservationStatus } from '@prisma/client';

let mockDb: PrismaClient;
jest.mock('@libs/database/prisma/prisma', () => ({
  get prisma() {
    return mockDb;
  },
}));
jest.mock('uuid', () => ({ validate: jest.fn(() => true) }));

const postgres = process.env.TEST_DATABASE_URL ? describe : describe.skip;
postgres('remise des packs', () => {
  const [a, b, c, owner] = Array.from({ length: 4 }, () => UUID.random().uuid);
  const pack = UUID.random();
  const day = DateValueObject.fromDateString('2026-12-10');
  const notifyHandover = jest.fn<Promise<void>, [PackHandoverNotice]>();
  const service = new NotifyPackHandoversService(new PackHandoverRepository(), {
    notifyHandover,
  } as unknown as ReservationNotificationPort);
  const reservations = new ReservationRepository({ logDomainEvent: jest.fn() });
  const run = () => service.execute(pack.uuid);
  const book = (offset: number, userId: string | null, status: ReservationStatus = 'CONFIRMED') =>
    mockDb.reservation.create({
      data: {
        id: UUID.random().uuid,
        packId: pack.uuid,
        userId,
        status,
        context: 'CLASSIC',
        createdAt: day.value,
        startingDate: day.startOfDayInUTC(offset).value,
        endingDate: day.startOfDayInUTC(offset + 1).value,
      },
    });
  const announced = (id: string) =>
    notifyHandover.mock.calls
      .map(([n]) => n)
      .filter((n) => n.reservationId === id)
      .map((n) => [n.recipient.id, n.contact?.id, n.previouslyNotified]);
  async function shownContact(id: string) {
    const { packReservations } = await reservations.findAllReservationsByPackId(pack);
    return packReservations.find((r) => r.id.uuid === id)?.pickupContactId;
  }

  beforeAll(async () => {
    mockDb = new PrismaClient({ datasourceUrl: process.env.TEST_DATABASE_URL });
    await mockDb.user.createMany({
      data: [a, b, c, owner].map((id) => ({
        id,
        externalAuthId: id,
        email: id + '@example.test',
        isActive: true,
        createdAt: day.value,
      })),
    });
    await mockDb.pack.create({
      data: {
        id: pack.uuid,
        label: 'Test remise',
        ownerId: owner,
        order: 0,
        flightsHours: 0,
        flightsCount: 0,
        createdAt: day.value,
      },
    });
  });
  beforeEach(() => {
    jest.spyOn(DateValueObject, 'todayInParis').mockReturnValue(day);
    jest.spyOn(DateValueObject, 'currentHourInParis').mockReturnValue(9);
    notifyHandover.mockReset().mockResolvedValue(undefined);
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    await mockDb.reservation.deleteMany({ where: { packId: pack.uuid } });
    await mockDb.pack.update({ where: { id: pack.uuid }, data: { isArchived: false } });
  });
  afterAll(async () => {
    await mockDb.pack.delete({ where: { id: pack.uuid } });
    await mockDb.user.deleteMany({ where: { id: { in: [a, b, c, owner] } } });
    await mockDb.$disconnect();
  });

  it('annonce A → C à J-2 puis corrige chaque destinataire si B s’intercale ou annule', async () => {
    await book(-4, a, 'CLOSED');
    const pickup = await book(2, c);
    await book(6, a);
    jest.spyOn(DateValueObject, 'currentHourInParis').mockReturnValue(8);
    await run();
    expect(notifyHandover).not.toHaveBeenCalled();
    expect(await shownContact(pickup.id)).toBe(a);
    jest.spyOn(DateValueObject, 'currentHourInParis').mockReturnValue(9);
    await Promise.all([run(), run()]);
    expect(announced(pickup.id)).toEqual(
      expect.arrayContaining([
        [a, c, false],
        [c, a, false],
      ]),
    );
    expect(notifyHandover).toHaveBeenCalledTimes(2);

    notifyHandover.mockClear();
    const between = await book(1, b);
    expect(await shownContact(pickup.id)).toBe(b);
    await run();
    expect(announced(pickup.id)).toEqual(
      expect.arrayContaining([
        [a, undefined, true],
        [b, c, false],
        [c, b, true],
      ]),
    );
    expect(announced(between.id)).toEqual(
      expect.arrayContaining([
        [a, b, false],
        [b, a, false],
      ]),
    );
    expect(notifyHandover).toHaveBeenCalledTimes(5);

    notifyHandover.mockClear();
    await mockDb.reservation.update({ where: { id: between.id }, data: { status: 'CANCELLED' } });
    expect(await shownContact(pickup.id)).toBe(a);
    await run();
    expect(announced(pickup.id)).toEqual(
      expect.arrayContaining([
        [a, c, false],
        [b, undefined, true],
        [c, a, true],
      ]),
    );
    expect(announced(between.id)).toHaveLength(2);
    notifyHandover.mockClear();
    await run();
    expect(notifyHandover).not.toHaveBeenCalled();
  });

  it('reprend seulement le destinataire en échec et utilise le responsable sans prédécesseur identifié', async () => {
    await book(-5, a, 'CLOSED');
    await book(-1, null);
    const pickup = await book(0, c);
    expect(await shownContact(pickup.id)).toBe(owner);
    notifyHandover.mockRejectedValueOnce(new Error('Mailgun indisponible'));
    await expect(run()).rejects.toThrow('1 envoi');
    const failed = notifyHandover.mock.calls[0][0].recipient.id;
    notifyHandover.mockClear();
    await run();
    expect(notifyHandover).toHaveBeenCalledTimes(1);
    expect(notifyHandover.mock.calls[0][0].recipient.id).toBe(failed);
  });

  it('ignore les remises à soi-même, les dates passées et les packs archivés', async () => {
    await book(-1, c);
    await book(0, c);
    const later = await book(1, a);
    await mockDb.pack.update({ where: { id: pack.uuid }, data: { isArchived: true } });
    expect(await shownContact(later.id)).toBeUndefined();
    await run();
    expect(notifyHandover).not.toHaveBeenCalled();
    await mockDb.pack.update({ where: { id: pack.uuid }, data: { isArchived: false } });
    await run();
    expect(announced(later.id)).toHaveLength(2);
    expect(notifyHandover).toHaveBeenCalledTimes(2);
  });
});
