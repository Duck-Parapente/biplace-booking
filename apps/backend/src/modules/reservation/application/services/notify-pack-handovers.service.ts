import { DateValueObject } from '@libs/ddd/date.value-object';
import { PackHandoverRepositoryPort } from '@modules/reservation/domain/ports/pack-handover.port';
import { ReservationNotificationPort } from '@modules/reservation/domain/ports/reservation-notification.port';
import { RESERVATION_NOTIFICATION_PORT } from '@modules/reservation/reservation.di-tokens';
import { Inject, Injectable, Logger } from '@nestjs/common';

@Injectable()
export class NotifyPackHandoversService {
  private readonly logger = new Logger(NotifyPackHandoversService.name);

  constructor(
    private readonly handovers: PackHandoverRepositoryPort,
    @Inject(RESERVATION_NOTIFICATION_PORT) private readonly mail: ReservationNotificationPort,
  ) {}

  async execute(packId?: string): Promise<void> {
    const today = DateValueObject.todayInParis();
    const lastDay = DateValueObject.currentHourInParis() >= 9 ? 2 : 1;
    const due = await this.handovers.findDue(
      today.value,
      today.startOfDayInUTC(lastDay).value,
      packId,
    );
    let failed = 0;
    for (const id of due) {
      for (const recipientId of await this.handovers.findChangedRecipients(id)) {
        try {
          await this.handovers.deliverIfChanged(id, recipientId, (notice) =>
            this.mail.notifyHandover(notice),
          );
        } catch (error) {
          this.logger.error(
            `Failed to notify recipient ${recipientId} for handover ${id}`,
            (error as Error).stack,
          );
          failed++;
        }
      }
    }
    if (failed) throw new Error(`Échec de ${failed} envoi(s) de mise en relation.`);
  }
}
