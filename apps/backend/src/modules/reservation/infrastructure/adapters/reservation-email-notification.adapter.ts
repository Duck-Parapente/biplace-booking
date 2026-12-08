import { envKeys } from '@libs/config/env.constants';
import { prisma } from '@libs/database/prisma/prisma';
import { UUID } from '@libs/ddd/uuid.value-object';
import { MailClient } from '@libs/mail/mail.client';
import { PackHandoverNotice } from '@modules/reservation/domain/ports/pack-handover.port';
import { ReservationNotificationPort } from '@modules/reservation/domain/ports/reservation-notification.port';
import { FlightLogProps } from '@modules/reservation/domain/reservation.types';
import { Injectable, Logger } from '@nestjs/common';
import { participationLink } from 'shared';

const TEMPLATE_RESERVATION_CONFIRMATION = 'reservation_confirmed';
const TEMPLATE_RESERVATION_CANCEL = 'reservation_cancelled';
const TEMPLATE_RESERVATION_CLOSING = 'reservation_closed';

const formatDate = (date: Date): string => {
  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  });
};

function packInfoUrl(packId: string, reservationId: string): string {
  const url = new URL('/infos-packs', process.env[envKeys.frontendUrl]);
  url.searchParams.set('packId', packId);
  url.searchParams.set('reservationId', reservationId);
  return url.href;
}

@Injectable()
export class ReservationEmailNotificationAdapter implements ReservationNotificationPort {
  private readonly logger = new Logger(ReservationEmailNotificationAdapter.name);

  constructor(private readonly mailClient: MailClient) {}

  async notifyReservationCreated(
    reservationId: UUID,
    explanationTable: string,
    initiatedBy?: UUID,
  ): Promise<void> {
    await this.sendReservationNotificationEmail(
      reservationId,
      initiatedBy,
      TEMPLATE_RESERVATION_CONFIRMATION,
      explanationTable,
    );
  }

  async notifyHandover(notice: PackHandoverNotice): Promise<void> {
    const { recipient, contact, role, previouslyNotified } = notice;
    const contactName =
      contact && ([contact.firstName, contact.lastName].filter(Boolean).join(' ') || contact.email);
    let message = 'La remise annoncée pour cette réservation n’est plus à organiser de ton côté.';
    if (contact) {
      message =
        role === 'pickup'
          ? `Contacte ${contactName} pour convenir du lieu et de l’heure de récupération.`
          : `${contactName} a réservé le pack. Contacte ce pilote pour organiser la remise.`;
    }

    await this.mailClient.sendTemplate({
      to: recipient.email,
      template: 'pack_handover',
      variables: {
        heading: previouslyNotified ? 'Changement de remise' : 'Organiser la remise du pack',
        selectedPackLabel: notice.packLabel,
        startingDateLabel: formatDate(notice.startingDate),
        message,
        contactEmail: contact?.email,
        contactPhone: contact?.phoneNumber || undefined,
        packInfoUrl: packInfoUrl(notice.packId, notice.reservationId),
      },
    });
  }

  async notifyReservationCancelled(reservationId: UUID, initiatedBy?: UUID): Promise<void> {
    await this.sendReservationNotificationEmail(
      reservationId,
      initiatedBy,
      TEMPLATE_RESERVATION_CANCEL,
    );
  }

  async notifyReservationClosed(
    reservationId: UUID,
    flightLog: FlightLogProps,
    packNote?: string,
  ): Promise<void> {
    try {
      const { pack, user, startingDate } = await prisma.reservation.findUniqueOrThrow({
        where: { id: reservationId.uuid },
        include: {
          user: true,
          pack: {
            select: {
              owner: true,
              label: true,
            },
          },
        },
      });

      if (!user) {
        this.logger.warn(
          `No user found for reservation ${reservationId.uuid}, skipping email notification.`,
        );
        return;
      }

      await this.mailClient.sendTemplate({
        to: [
          ...(user ? [user.email] : []),
          ...(flightLog.shouldWarnPackOwner ? [pack.owner.email] : []),
        ],
        template: TEMPLATE_RESERVATION_CLOSING,
        variables: {
          startingDateLabel: formatDate(startingDate),
          selectedPackLabel: pack.label,
          flightsCount: flightLog.flightsCount.value,
          flightTimeMinutes: flightLog.flightTimeMinutes.value,
          publicComment: packNote ?? '-',
        },
      });
    } catch (error) {
      this.logger.error(
        `Failed to send reservation closed email: ${(error as Error).message}`,
        (error as Error).stack,
      );
    }
  }

  async notifyPackOwnerOfFlightLog(logId: string): Promise<void> {
    const log = await prisma.flightLog.findUniqueOrThrow({
      where: { id: logId },
      include: { pilot: true, reservation: { include: { pack: { include: { owner: true } } } } },
    });
    const { pack, startingDate } = log.reservation;
    const pilot =
      [log.pilot?.firstName, log.pilot?.lastName].filter(Boolean).join(' ') ||
      log.pilot?.email ||
      'Un pilote';
    await this.mailClient.sendEmail({
      to: pack.owner.email,
      subject: `Observation sur le pack ${pack.label}`,
      text: [
        `${pilot} souhaite te prévenir au sujet du pack ${pack.label} pour la journée du ${formatDate(startingDate)}.`,
        `Vol et gonflage déclarés par ce pilote : ${log.flightsMinutes} min. Nombre de vols : ${log.flightsCount}.`,
        log.publicComment,
      ]
        .filter(Boolean)
        .join('\n\n'),
    });
  }

  private async sendReservationNotificationEmail(
    reservationId: UUID,
    initiatedBy: UUID | undefined,
    template: string,
    explanationTable?: string,
  ): Promise<void> {
    this.logger.log(
      `sendNotificationEmail called for ${reservationId.uuid} with template ${template}`,
    );

    try {
      const { pack, user, startingDate } = await prisma.reservation.findUniqueOrThrow({
        where: { id: reservationId.uuid },
        include: {
          user: true,
          pack: true,
        },
      });

      const initiator = initiatedBy
        ? await prisma.user.findUnique({
            where: { id: initiatedBy.uuid },
          })
        : null;

      if (!user) {
        this.logger.warn(
          `No user found for reservation ${reservationId.uuid}, skipping email notification.`,
        );
        return;
      }

      await this.mailClient.sendTemplate({
        to: user.email,
        template,
        variables: {
          nickname: user.firstName || '',
          startingDateLabel: formatDate(startingDate),
          selectedPackLabel: pack.label,
          initiatorName: initiator
            ? [initiator.firstName, initiator.lastName].filter(Boolean).join(' ')
            : `l'attribution automatique`,
          explanationTable,
          ...(template === TEMPLATE_RESERVATION_CONFIRMATION && {
            passengerContributionUrl: participationLink,
            packInfoUrl: packInfoUrl(pack.id, reservationId.uuid),
          }),
        },
      });
    } catch (error) {
      this.logger.error(
        `Failed to send ${template} email: ${(error as Error).message}`,
        (error as Error).stack,
      );
    }
  }
}
