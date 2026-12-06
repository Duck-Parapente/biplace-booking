import { UUID } from '@libs/ddd/uuid.value-object';
import { JwtAuthGuard } from '@libs/guards/jwt-auth.guard';
import { AuthenticatedUser } from '@libs/guards/jwt.strategy';
import { MaintenanceModeGuard } from '@libs/guards/maintenance-mode.guard';
import { Roles } from '@libs/guards/roles.decorator';
import { RolesGuard } from '@libs/guards/roles.guard';
import { CloseReservationCommand } from '@modules/reservation/application/commands/close-reservation/close-reservation.command';
import { CloseReservationService } from '@modules/reservation/application/commands/close-reservation/close-reservation.service';
import { ReservationAuthorizationService } from '@modules/reservation/application/services/reservation-authorization.service';
import { ReservationRepositoryPort } from '@modules/reservation/domain/ports/reservation.repository.port';
import {
  CannotCloseReservationException,
  ReservationNotFoundException,
} from '@modules/reservation/domain/reservation.exceptions';
import { RESERVATION_REPOSITORY } from '@modules/reservation/reservation.di-tokens';
import {
  Controller,
  Logger,
  UseGuards,
  Post,
  Param,
  NotFoundException,
  Request,
  Inject,
  BadRequestException,
  Body,
} from '@nestjs/common';
import { CloseReservationDto, UserRoles } from 'shared';

@Controller('reservations')
@UseGuards(JwtAuthGuard, MaintenanceModeGuard, RolesGuard)
@Roles(UserRoles.USER)
export class CloseReservationHttpController {
  private readonly logger = new Logger(CloseReservationHttpController.name);

  constructor(
    private readonly closeReservationService: CloseReservationService,
    private readonly reservationAuthorizationService: ReservationAuthorizationService,
    @Inject(RESERVATION_REPOSITORY)
    private readonly reservationRepository: ReservationRepositoryPort,
  ) {}

  @Post(':id/close')
  async closeReservation(
    @Param('id') id: string,
    @Request() { user: { id: userId, roles } }: { user: AuthenticatedUser },
    @Body()
    { flightTimeMinutes, flightsCount, packNote, shouldWarnPackOwner }: CloseReservationDto,
  ) {
    const reservationId = new UUID({ uuid: id });
    const reservation = await this.reservationRepository.findById(reservationId);

    if (!reservation) {
      throw new NotFoundException({
        label: 'Réservation introuvable.',
        message: `Reservation not found: ${id}`,
      });
    }

    await this.reservationAuthorizationService.checkUserIsAllowedToCloseReservation(
      reservation,
      userId,
      roles,
    );

    if ((flightTimeMinutes == null) !== (flightsCount == null)) {
      throw new BadRequestException('Renseigne à la fois la durée et le nombre de vols.');
    }
    const command = new CloseReservationCommand({
      reservation,
      lastLog:
        flightTimeMinutes != null && flightsCount != null
          ? { flightTimeMinutes, flightsCount }
          : undefined,
      shouldWarnPackOwner,
      packNote,
      metadata: {
        userId,
      },
    });

    try {
      await this.closeReservationService.execute(command);

      return { message: 'Reservation closed' };
    } catch (error) {
      this.logger.error('Error closing reservation', error);

      if (error instanceof ReservationNotFoundException) {
        throw new NotFoundException({ label: error.label, message: error.message });
      }

      if (error instanceof CannotCloseReservationException) {
        throw new BadRequestException({ label: error.label, message: error.message });
      }

      throw error;
    }
  }
}
