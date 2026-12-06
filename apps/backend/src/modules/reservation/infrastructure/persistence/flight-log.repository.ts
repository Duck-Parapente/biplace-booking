import { orderedParticipants } from '@libs/database/helpers/current-scores';
import { prisma } from '@libs/database/prisma/prisma';
import { DateValueObject } from '@libs/ddd/date.value-object';
import { Integer } from '@libs/ddd/integer.value-object';
import { UUID } from '@libs/ddd/uuid.value-object';
import { EVENT_EMITTER } from '@libs/events/domain/event-emitter.di-tokens';
import { EventEmitterPort } from '@libs/events/domain/event-emitter.port';
import {
  CloseFlightDay,
  FlightLogRepositoryPort,
} from '@modules/reservation/domain/ports/flight-log.repository.port';
import { flightDayCost } from '@modules/reservation/domain/reservation-cost.helper';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { FlightLogInputDto, MAX_RESERVATION_PILOTS, ReservationParticipationDto } from 'shared';

import { toEntity } from './reservation.repository';

async function lockedReservation(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM "Reservation" WHERE id = ${id} FOR UPDATE`;
  const reservation = await tx.reservation.findUnique({
    where: { id },
    include: { participants: { ...orderedParticipants, select: { userId: true, joinedAt: true } } },
  });
  if (!reservation) throw new NotFoundException('Réservation introuvable.');
  return reservation;
}

function checkFlightDay(reservation: Awaited<ReturnType<typeof lockedReservation>>) {
  if (
    !reservation.userId ||
    reservation.status === 'CANCELLED' ||
    reservation.startingDate > DateValueObject.todayInParis().value
  ) {
    throw new ConflictException(
      'La participation est ouverte à partir du jour de vol sur une réservation avec titulaire.',
    );
  }
}

function logValues(log: FlightLogInputDto) {
  if (log.flightsCount > log.flightTimeMinutes) {
    throw new BadRequestException('Prévois au moins une minute par vol.');
  }
  return { flightsCount: log.flightsCount, flightsMinutes: log.flightTimeMinutes };
}

@Injectable()
export class FlightLogRepository implements FlightLogRepositoryPort {
  constructor(@Inject(EVENT_EMITTER) private readonly eventEmitter: EventEmitterPort) {}

  async getParticipation(id: string): Promise<ReservationParticipationDto> {
    const reservation = await prisma.reservation.findUnique({
      where: { id },
      include: {
        participants: orderedParticipants,
        flightLogs: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
      },
    });
    if (!reservation) throw new NotFoundException('Réservation introuvable.');
    return {
      pilotIds: [
        ...(reservation.userId ? [reservation.userId] : []),
        ...reservation.participants.map((p) => p.userId),
      ],
      ...flightDayCost(reservation),
      flightLogs: reservation.flightLogs.map((log) => ({
        id: log.id,
        pilotId: log.pilotId,
        flightTimeMinutes: log.flightsMinutes,
        flightsCount: log.flightsCount,
        publicComment: log.publicComment,
      })),
    };
  }

  async claim(reservationId: string, userId: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const reservation = await lockedReservation(tx, reservationId);
      checkFlightDay(reservation);
      if (
        reservation.userId === userId ||
        reservation.participants.some((p) => p.userId === userId)
      )
        return;
      if (reservation.participants.length + 1 >= MAX_RESERVATION_PILOTS) {
        throw new ConflictException('Les trois pilotes sont déjà déclarés.');
      }
      const previous = reservation.participants[reservation.participants.length - 1];
      const joinedAt = new Date(Math.max(Date.now(), (previous?.joinedAt.getTime() ?? 0) + 1));
      await tx.reservationParticipant.create({ data: { reservationId, userId, joinedAt } });
    });
  }

  async saveLog(
    reservationId: string,
    userId: string,
    id: string,
    log: FlightLogInputDto,
  ): Promise<boolean> {
    const values = logValues(log);
    const publicComment = log.packNote?.trim() || null;
    return prisma.$transaction(async (tx) => {
      const reservation = await lockedReservation(tx, reservationId);
      checkFlightDay(reservation);
      if (!reservation.participants.some((p) => p.userId === userId)) {
        throw new ForbiddenException('Cette saisie est réservée aux participants déclarés.');
      }
      const existing = await tx.flightLog.findFirst({ where: { reservationId, pilotId: userId } });
      if (existing) {
        if (
          existing.id === id &&
          existing.flightsCount === values.flightsCount &&
          existing.flightsMinutes === values.flightsMinutes &&
          existing.publicComment === publicComment
        ) {
          return false;
        }
        throw new ConflictException('Ta saisie pour cette réservation est définitive.');
      }
      const inserted = await tx.flightLog.createMany({
        data: {
          id,
          reservationId,
          pilotId: userId,
          createdAt: new Date(),
          publicComment,
          ...values,
        },
        skipDuplicates: true,
      });
      if (!inserted.count) throw new ConflictException('Identifiant de saisie déjà utilisé.');
      return true;
    });
  }

  async close(
    id: string,
    { lastLog, packNote, shouldWarnPackOwner, metadata }: CloseFlightDay,
  ): Promise<void> {
    const closed = await prisma.$transaction(async (tx) => {
      const record = await lockedReservation(tx, id);
      const reservation = toEntity(record);
      if (lastLog) {
        if (
          await tx.flightLog.findFirst({
            where: { reservationId: id, pilotId: record.userId },
            select: { id: true },
          })
        ) {
          throw new ConflictException(
            'Les vols du titulaire ont déjà été saisis. Clôture sans nouvelle saisie.',
          );
        }
        await tx.flightLog.create({
          data: {
            id: UUID.random().uuid,
            reservationId: id,
            pilotId: record.userId,
            createdAt: new Date(),
            ...logValues(lastLog),
          },
        });
      }
      const { _sum } = await tx.flightLog.aggregate({
        where: { reservationId: id },
        _sum: { flightsCount: true, flightsMinutes: true },
      });
      reservation.close(
        {
          flightTimeMinutes: new Integer({ value: _sum.flightsMinutes ?? 0 }),
          flightsCount: new Integer({ value: _sum.flightsCount ?? 0 }),
          shouldWarnPackOwner,
        },
        packNote,
        metadata,
      );
      await tx.reservation.update({
        where: { id },
        data: {
          status: reservation.status,
          automaticCost: reservation.automaticCost?.value,
        },
      });
      return reservation;
    });
    await closed.publishEvents(this.eventEmitter);
  }
}
