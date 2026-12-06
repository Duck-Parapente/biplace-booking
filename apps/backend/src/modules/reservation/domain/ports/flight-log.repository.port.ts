import { DomainEventMetadata } from '@libs/ddd';
import type { FlightLogInputDto, ReservationParticipationDto } from 'shared';

export interface CloseFlightDay {
  lastLog?: FlightLogInputDto;
  shouldWarnPackOwner: boolean;
  packNote?: string;
  metadata: DomainEventMetadata;
}

export interface FlightLogRepositoryPort {
  getParticipation(reservationId: string): Promise<ReservationParticipationDto>;
  claim(reservationId: string, userId: string): Promise<void>;
  saveLog(
    reservationId: string,
    userId: string,
    logId: string,
    log: FlightLogInputDto,
  ): Promise<boolean>;
  close(reservationId: string, day: CloseFlightDay): Promise<void>;
}
