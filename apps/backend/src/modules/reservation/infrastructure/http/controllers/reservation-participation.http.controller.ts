import { JwtAuthGuard } from '@libs/guards/jwt-auth.guard';
import { AuthenticatedUser } from '@libs/guards/jwt.strategy';
import { MaintenanceModeGuard } from '@libs/guards/maintenance-mode.guard';
import { Roles } from '@libs/guards/roles.decorator';
import { RolesGuard } from '@libs/guards/roles.guard';
import { FlightLogRepositoryPort } from '@modules/reservation/domain/ports/flight-log.repository.port';
import { ReservationNotificationPort } from '@modules/reservation/domain/ports/reservation-notification.port';
import {
  FLIGHT_LOG_REPOSITORY,
  RESERVATION_NOTIFICATION_PORT,
} from '@modules/reservation/reservation.di-tokens';
import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Put,
  Request,
  UseGuards,
} from '@nestjs/common';
import { FlightLogInputDto, UserRoles } from 'shared';

@Controller('reservations/:id')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRoles.USER)
export class ReservationParticipationHttpController {
  constructor(
    @Inject(FLIGHT_LOG_REPOSITORY) private readonly logs: FlightLogRepositoryPort,
    @Inject(RESERVATION_NOTIFICATION_PORT)
    private readonly notifications: ReservationNotificationPort,
  ) {}

  @Get('participation')
  details(@Param('id', ParseUUIDPipe) id: string) {
    return this.logs.getParticipation(id);
  }

  @Put('participation/me')
  @UseGuards(MaintenanceModeGuard)
  async claim(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() { user }: { user: AuthenticatedUser },
  ) {
    await this.logs.claim(id, user.id.uuid);
    return { saved: true };
  }

  @Put('flight-logs/:logId')
  @UseGuards(MaintenanceModeGuard)
  async saveLog(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('logId', ParseUUIDPipe) logId: string,
    @Request() { user }: { user: AuthenticatedUser },
    @Body() log: FlightLogInputDto,
  ) {
    const created = await this.logs.saveLog(id, user.id.uuid, logId, log);
    if (created && log.shouldWarnPackOwner) {
      try {
        await this.notifications.notifyPackOwnerOfFlightLog(logId);
      } catch {
        return { saved: true, notificationFailed: true };
      }
    }
    return { saved: true };
  }
}
