import { UUID } from '@libs/ddd/uuid.value-object';

import { FlightLogProps } from '../reservation.types';

import { PackHandoverNotice } from './pack-handover.port';

export interface ReservationNotificationPort {
  notifyHandover(notice: PackHandoverNotice): Promise<void>;
  notifyReservationCreated(
    reservationId: UUID,
    explanationTable: string,
    userId?: UUID,
  ): Promise<void>;
  notifyReservationCancelled(reservationId: UUID, userId?: UUID): Promise<void>;
  notifyPackOwnerOfFlightLog(logId: string): Promise<void>;
  notifyReservationClosed(
    reservationId: UUID,
    flightLog: FlightLogProps,
    packNote?: string,
  ): Promise<void>;
}
