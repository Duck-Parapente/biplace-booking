import { DateValueObject } from '@libs/ddd/date.value-object';
import { Integer } from '@libs/ddd/integer.value-object';
import { UUID, UuidProps } from '@libs/ddd/uuid.value-object';
import type { FlightDayCost, PilotFlightLogDto } from 'shared';

interface BaseReservationProps {
  packId: UUID;
  userId?: UUID;
  startingDate: DateValueObject;
  endingDate: DateValueObject;
  context: 'TRAINING' | 'CLASSIC';
  publicComment?: string;
  reservationWishId?: UUID;
}

export type CreateReservationProps = BaseReservationProps;
export type ReservationProps = BaseReservationProps & {
  manualCost: Integer | null;
  automaticCost: Integer | null;
  status: ReservationStatus;
};

export type PlanningReservationDto = BaseReservationProps & {
  id: UUID;
  isCancelable: boolean;
};

export interface PlanningPackData {
  packId: UuidProps;
  packLabel: string;
  pendingWishesCount: number;
  reservation: PlanningReservationDto | null;
}

export interface PlanningData {
  date: DateValueObject;
  packs: PlanningPackData[];
}

export enum ReservationStatus {
  CONFIRMED = 'CONFIRMED',
  CANCELLED = 'CANCELLED',
  CLOSED = 'CLOSED',
}

export interface FlightLogProps {
  flightTimeMinutes: Integer;
  flightsCount: Integer;
  publicComment?: string;
  shouldWarnPackOwner?: boolean;
}

interface PackReservation {
  pickupContactId?: string;
  id: UUID;
  startingDate: DateValueObject;
  endingDate: DateValueObject;
  status: ReservationStatus;
  manualCost: Integer | null;
  automaticCost: Integer | null;
  userId?: UUID;
  sharedCost?: FlightDayCost;
  participantIds: string[];
  flightLogs: PilotFlightLogDto[];
}

export type PackReservationsWithDetails = {
  packReservations: PackReservation[];
  totalFlightsCount: Integer;
  totalFlightsMinutes: Integer;
  ownerFullName: string;
  description: string | null;
  details: string | null;
  lastControlDate: DateValueObject | null;
  lastRescueFoldingDate: DateValueObject | null;
  flightsMinutesSinceLastControlDate: Integer | null;
};
