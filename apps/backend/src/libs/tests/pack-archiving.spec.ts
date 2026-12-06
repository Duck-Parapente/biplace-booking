import { DateValueObject } from '@libs/ddd/date.value-object';
import { Integer } from '@libs/ddd/integer.value-object';
import { UUID } from '@libs/ddd/uuid.value-object';
import { UpdatePackCommand } from '@modules/pack/application/commands/update-pack/update-pack.command';
import { UpdatePackService } from '@modules/pack/application/commands/update-pack/update-pack.service';
import { GetPacksService } from '@modules/pack/application/queries/get-packs/get-packs.service';
import { PackEntity } from '@modules/pack/domain/pack.entity';
import { PackRepositoryPort } from '@modules/pack/domain/ports/pack.repository.port';
import { CreateReservationCommand } from '@modules/reservation/application/commands/create-reservation/create-reservation.command';
import { CreateReservationService } from '@modules/reservation/application/commands/create-reservation/create-reservation.service';
import { CreateReservationWishCommand } from '@modules/reservation/application/commands/create-reservation-wish/create-reservation-wish.command';
import { CreateReservationWishService } from '@modules/reservation/application/commands/create-reservation-wish/create-reservation-wish.service';
import { UpdateReservationWishService } from '@modules/reservation/application/commands/update-reservation-wish/update-reservation-wish.service';
import { GetPackReservationsService } from '@modules/reservation/application/queries/get-pack-reservations/get-pack-reservations.service';
import { GetPlanningService } from '@modules/reservation/application/queries/get-planning/get-planning.service';
import { PlanningDomainService } from '@modules/reservation/domain/planning.domain-service';
import { ReservationWishRepositoryPort } from '@modules/reservation/domain/ports/reservation-wish.repository.port';
import { ReservationRepositoryPort } from '@modules/reservation/domain/ports/reservation.repository.port';
import { ReservationWishDomainService } from '@modules/reservation/domain/reservation-wish.domain-service';
import { ReservationDomainService } from '@modules/reservation/domain/reservation.domain-service';
import {
  PackReservationsWithDetails,
  ReservationStatus,
} from '@modules/reservation/domain/reservation.types';
import { BadRequestException } from '@nestjs/common';

// Match the existing Jest workaround for uuid's ESM-only package.
jest.mock('uuid', () => ({ validate: jest.fn(() => true) }));

describe('Pack archiving across reservation use cases', () => {
  const userId = UUID.random();
  const startingDate = DateValueObject.fromDateString('2099-06-01');
  const endingDate = DateValueObject.fromDateString('2099-06-02');
  let pack: PackEntity;
  let otherPack: PackEntity;
  let getPacks: GetPacksService;
  let updatePack: UpdatePackService;
  let createWish: CreateReservationWishService;
  let createReservation: CreateReservationService;
  let reservations: jest.Mocked<ReservationRepositoryPort>;
  let wishes: jest.Mocked<ReservationWishRepositoryPort>;

  beforeEach(() => {
    pack = PackEntity.create({ ownerId: userId, label: 'Pack à archiver' }, {});
    otherPack = PackEntity.create({ ownerId: userId, label: 'Pack actif' }, {});
    const packs = [pack, otherPack];
    const packRepository: PackRepositoryPort = {
      create: jest.fn(),
      update: jest.fn(),
      findAll: async () => packs,
      findById: async (id) => packs.find((pack) => pack.id.equals(id)) ?? null,
      isPackOwnedByUser: jest.fn(),
    };
    getPacks = new GetPacksService(packRepository);
    updatePack = new UpdatePackService(packRepository);
    reservations = {
      create: jest.fn(),
      cancel: jest.fn(),
      updateManualCost: jest.fn(),
      existsByPackAndDate: jest.fn().mockResolvedValue(false),
      findAvailablePacks: jest.fn(),
      findConfirmedAndClosedReservationsByDateRange: jest.fn().mockResolvedValue([]),
      findById: jest.fn(),
      findAllReservationsByPackId: jest.fn(),
    };
    wishes = {
      create: jest.fn(),
      existsNotCancelledForStartingDateAndUser: jest.fn().mockResolvedValue(false),
      findPendingWishesByDateRange: jest.fn().mockResolvedValue([]),
    } as unknown as jest.Mocked<ReservationWishRepositoryPort>;
    createWish = new CreateReservationWishService(
      wishes,
      new ReservationWishDomainService(wishes),
      getPacks,
    );
    createReservation = new CreateReservationService(
      reservations,
      new ReservationDomainService(reservations),
      new UpdateReservationWishService(wishes),
      createWish,
      getPacks,
    );
  });

  const archivePack = async (isArchived = true) => {
    await updatePack.execute(
      new UpdatePackCommand({ packId: pack.id, updates: { isArchived }, metadata: { userId } }),
    );
  };

  const reserve = (packId: UUID, withUser = false) =>
    createReservation.execute(
      new CreateReservationCommand({
        reservation: {
          packId,
          startingDate,
          endingDate,
          context: 'CLASSIC',
          ...(withUser && { userId }),
        },
        metadata: { userId },
        explanationTable: '',
      }),
    );

  it('keeps archived packs identifiable while excluding them from active choices', async () => {
    await archivePack();
    expect((await getPacks.execute()).map((pack) => pack.label)).toEqual([
      'Pack à archiver',
      'Pack actif',
    ]);
    expect(await getPacks.execute({ includeArchived: false })).toEqual([otherPack]);
  });

  it.each([0, 1])(
    'hides archived packs from today and future planning (day offset: %s)',
    async (dayOffset) => {
      await archivePack();
      const planningStart = DateValueObject.todayInParis().startOfDayInUTC(dayOffset);
      const planningEnd = planningStart.startOfDayInUTC(1);
      reservations.findConfirmedAndClosedReservationsByDateRange.mockResolvedValue([
        {
          id: UUID.random(),
          packId: pack.id,
          startingDate: planningStart,
          endingDate: planningEnd,
          context: 'CLASSIC',
          participantIds: [],
          isCancelable: true,
        },
      ]);
      const planning = new GetPlanningService(
        reservations,
        wishes,
        new PlanningDomainService(),
        getPacks,
      );
      const days = await planning.execute(planningStart, planningEnd);
      expect(days).toHaveLength(1);
      expect(days[0].packs.map((pack) => pack.packLabel)).toEqual(['Pack actif']);
    },
  );

  it.each(['2026-06-10', '2026-06-11'])(
    'keeps reservations on or after archiving hidden once their date is in the past (%s)',
    async (reservationDate) => {
      jest.useFakeTimers({ now: new Date('2026-06-10T12:00:00Z') });
      try {
        await archivePack();
        const planningStart = DateValueObject.fromDateString(reservationDate);
        const planningEnd = planningStart.startOfDayInUTC(1);
        reservations.findConfirmedAndClosedReservationsByDateRange.mockResolvedValue([
          {
            id: UUID.random(),
            packId: pack.id,
            startingDate: planningStart,
            endingDate: planningEnd,
            context: 'CLASSIC',
            isCancelable: false,
            participantIds: [],
          },
        ]);
        const planning = new GetPlanningService(
          reservations,
          wishes,
          new PlanningDomainService(),
          getPacks,
        );

        jest.setSystemTime(new Date('2026-06-20T12:00:00Z'));
        const days = await planning.execute(planningStart, planningEnd);
        expect(days).toHaveLength(1);
        expect(days[0].packs).toEqual([]);
      } finally {
        jest.useRealTimers();
      }
    },
  );

  it.each(['2026-06-10T12:00:00Z', '2026-06-09T22:30:00Z'])(
    'uses the Paris archive day to preserve history and restore later reservations (%s)',
    async (archiveTime) => {
      jest.useFakeTimers({ now: new Date(archiveTime) });
      try {
        await archivePack();
        const beforeArchive = DateValueObject.fromDateString('2026-06-09');
        const archiveDay = beforeArchive.startOfDayInUTC(1);
        const afterArchive = beforeArchive.startOfDayInUTC(2);
        const planningEnd = beforeArchive.startOfDayInUTC(3);
        reservations.findConfirmedAndClosedReservationsByDateRange.mockResolvedValue(
          [beforeArchive, archiveDay, afterArchive].map((startingDate) => ({
            id: UUID.random(),
            packId: pack.id,
            startingDate,
            endingDate: startingDate.startOfDayInUTC(1),
            context: 'CLASSIC',
            isCancelable: false,
            participantIds: [],
          })),
        );
        const planning = new GetPlanningService(
          reservations,
          wishes,
          new PlanningDomainService(),
          getPacks,
        );

        jest.setSystemTime(new Date('2026-06-20T12:00:00Z'));
        const archivedDays = await planning.execute(beforeArchive, planningEnd);
        expect(archivedDays.map(({ packs }) => packs.map(({ packLabel }) => packLabel))).toEqual([
          [pack.label],
          [],
          [],
        ]);

        await archivePack(false);
        const restoredDays = await planning.execute(beforeArchive, planningEnd);
        expect(restoredDays.map(({ packs }) => packs.map(({ packLabel }) => packLabel))).toEqual([
          [pack.label],
          [pack.label],
          [pack.label],
        ]);
      } finally {
        jest.useRealTimers();
      }
    },
  );

  it('sets the archive date only on transitions to archived and clears it on restoration', async () => {
    jest.useFakeTimers({ now: new Date('2026-06-10T12:00:00Z') });
    try {
      expect(pack.archivedAt).toBeNull();
      await archivePack();
      expect(pack.archivedAt?.value).toEqual(new Date('2026-06-10T12:00:00Z'));

      jest.setSystemTime(new Date('2026-06-20T12:00:00Z'));
      await archivePack();
      pack.update({ label: 'Pack renommé' }, { userId });
      expect(pack.archivedAt?.value).toEqual(new Date('2026-06-10T12:00:00Z'));

      await archivePack(false);
      expect(pack.archivedAt).toBeNull();
      await archivePack();
      expect(pack.archivedAt?.value).toEqual(new Date('2026-06-20T12:00:00Z'));
    } finally {
      jest.useRealTimers();
    }
  });

  it('dates archiving when a pack is created already archived', () => {
    jest.useFakeTimers({ now: new Date('2026-06-10T12:00:00Z') });
    try {
      const archivedPack = PackEntity.create(
        { ownerId: userId, label: 'Archivé', isArchived: true },
        {},
      );
      expect(archivedPack.archivedAt?.value).toEqual(new Date('2026-06-10T12:00:00Z'));
    } finally {
      jest.useRealTimers();
    }
  });

  it('keeps past reservations of archived packs visible in the planning', async () => {
    await archivePack();
    const pastStart = DateValueObject.fromDateString('2020-06-01');
    const pastEnd = DateValueObject.fromDateString('2020-06-02');
    const reservationId = UUID.random();
    reservations.findConfirmedAndClosedReservationsByDateRange.mockResolvedValue([
      {
        id: reservationId,
        packId: pack.id,
        startingDate: pastStart,
        endingDate: pastEnd,
        context: 'CLASSIC',
        isCancelable: false,
        participantIds: [],
      },
    ]);
    const planning = new GetPlanningService(
      reservations,
      wishes,
      new PlanningDomainService(),
      getPacks,
    );
    const days = await planning.execute(pastStart, pastEnd);
    expect(days).toHaveLength(1);
    expect(days[0].packs).toHaveLength(1);
    expect(days[0].packs[0].packLabel).toBe(pack.label);
    expect(days[0].packs[0].reservation?.id).toEqual(reservationId);
  });

  it.each([false, true])(
    'rejects a manual reservation before any side effects (user: %s)',
    async (withUser) => {
      await archivePack();
      await expect(reserve(pack.id, withUser)).rejects.toThrow(BadRequestException);
      expect(reservations.create).not.toHaveBeenCalled();
      expect(wishes.create).not.toHaveBeenCalled();
    },
  );

  it('rejects a wish mixing active and archived choices without saving it', async () => {
    await archivePack();
    await expect(
      createWish.execute(
        new CreateReservationWishCommand({
          reservationWish: { userId, startingDate, packChoices: [otherPack.id, pack.id] },
          metadata: { userId },
        }),
      ),
    ).rejects.toThrow(BadRequestException);
    expect(wishes.create).not.toHaveBeenCalled();
  });

  it('allows reservations for active packs and for a restored pack', async () => {
    expect(pack.isArchived).toBe(false);
    await archivePack();
    await reserve(otherPack.id);
    await archivePack(false);
    await reserve(pack.id);
    expect(reservations.create).toHaveBeenCalledTimes(2);
    expect(await getPacks.execute({ includeArchived: false })).toEqual([pack, otherPack]);
  });

  it('allows new wishes after restoring the pack', async () => {
    await archivePack();
    await archivePack(false);
    await createWish.execute(
      new CreateReservationWishCommand({
        reservationWish: { userId, startingDate, packChoices: [pack.id] },
        metadata: { userId },
      }),
    );
    expect(wishes.create).toHaveBeenCalledTimes(1);
  });

  it('keeps the flight log available after archiving', async () => {
    const history: PackReservationsWithDetails = {
      packReservations: [
        {
          id: UUID.random(),
          startingDate,
          endingDate,
          status: ReservationStatus.CLOSED,
          manualCost: null,
          automaticCost: new Integer({ value: 24 }),
          participantIds: [],
          flightLogs: [],
        },
      ],
      totalFlightsCount: new Integer({ value: 4 }),
      totalFlightsMinutes: new Integer({ value: 120 }),
      ownerFullName: 'Responsable',
      description: null,
      details: null,
      lastControlDate: null,
      lastRescueFoldingDate: null,
      flightsMinutesSinceLastControlDate: null,
    };
    reservations.findAllReservationsByPackId.mockResolvedValue(history);
    await archivePack();
    expect(await new GetPackReservationsService(reservations).execute(pack.id)).toEqual(history);
  });
});
