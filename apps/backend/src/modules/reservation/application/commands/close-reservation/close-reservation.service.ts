import { FlightLogRepositoryPort } from '@modules/reservation/domain/ports/flight-log.repository.port';
import { FLIGHT_LOG_REPOSITORY } from '@modules/reservation/reservation.di-tokens';
import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { CloseReservationCommand } from './close-reservation.command';

@CommandHandler(CloseReservationCommand)
export class CloseReservationService implements ICommandHandler<CloseReservationCommand, void> {
  private readonly logger = new Logger(CloseReservationService.name);

  constructor(
    @Inject(FLIGHT_LOG_REPOSITORY)
    private readonly flightLogRepository: FlightLogRepositoryPort,
  ) {}

  async execute({ reservation, ...day }: CloseReservationCommand): Promise<void> {
    await this.flightLogRepository.close(reservation.id.uuid, day);
    this.logger.log(`Reservation ${reservation.id.uuid} closed`);
  }
}
