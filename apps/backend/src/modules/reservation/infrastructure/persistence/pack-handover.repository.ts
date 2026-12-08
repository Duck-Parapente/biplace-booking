import { prisma } from '@libs/database/prisma/prisma';
import {
  PackHandoverNotice,
  PackHandoverRepositoryPort,
} from '@modules/reservation/domain/ports/pack-handover.port';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

const contactFields = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  phoneNumber: true,
} as const;

async function changedNotices(
  db: Prisma.TransactionClient,
  reservationId: string,
): Promise<PackHandoverNotice[]> {
  const reservation = await db.reservation.findUniqueOrThrow({
    where: { id: reservationId },
    include: {
      pack: {
        select: { id: true, label: true, isArchived: true, owner: { select: contactFields } },
      },
      user: { select: contactFields },
      handoverNotices: { include: { recipient: { select: contactFields } } },
    },
  });
  const { pack, startingDate, status, user, handoverNotices } = reservation;
  // Closing a flight ends its pickup workflow. It still counts as a predecessor.
  if (status === 'CLOSED') return [];

  const desired = new Map<string, PackHandoverNotice>();
  const common = { packId: pack.id, packLabel: pack.label, startingDate, reservationId };
  if (status === 'CONFIRMED' && !pack.isArchived && user) {
    const previous = await db.reservation.findFirst({
      where: { packId: pack.id, startingDate: { lt: startingDate }, status: { not: 'CANCELLED' } },
      orderBy: [{ startingDate: 'desc' }, { id: 'desc' }],
      select: { user: { select: contactFields } },
    });
    const giver = previous?.user ?? pack.owner;
    if (giver.id !== user.id) {
      desired.set(user.id, {
        ...common,
        recipient: user,
        contact: giver,
        role: 'pickup',
        previouslyNotified: false,
      });
      desired.set(giver.id, {
        ...common,
        recipient: giver,
        contact: user,
        role: 'give',
        previouslyNotified: false,
      });
    }
  }

  for (const { recipient, contactId } of handoverNotices) {
    const next = desired.get(recipient.id);
    if (!next) {
      desired.set(recipient.id, {
        ...common,
        recipient,
        role: recipient.id === user?.id ? 'pickup' : 'give',
        previouslyNotified: true,
      });
    } else if (next.contact?.id === contactId) {
      desired.delete(recipient.id);
    } else {
      next.previouslyNotified = true;
    }
  }
  return [...desired.values()];
}

@Injectable()
export class PackHandoverRepository implements PackHandoverRepositoryPort {
  async findDue(start: Date, end: Date, packId?: string): Promise<string[]> {
    const due = await prisma.reservation.findMany({
      where: {
        packId,
        startingDate: { gte: start, lte: end },
        OR: [
          { status: 'CONFIRMED', userId: { not: null }, pack: { isArchived: false } },
          { status: { not: 'CLOSED' }, handoverNotices: { some: {} } },
        ],
      },
      orderBy: { startingDate: 'asc' },
      select: { id: true },
    });
    return due.map(({ id }) => id);
  }

  async findChangedRecipients(id: string) {
    return (await changedNotices(prisma, id)).map(({ recipient }) => recipient.id);
  }

  async deliverIfChanged(
    reservationId: string,
    recipientId: string,
    send: (notice: PackHandoverNotice) => Promise<void>,
  ) {
    // Events and the periodic job may overlap. Commit each accepted email separately.
    await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Reservation" WHERE id = ${reservationId} FOR UPDATE`;
        const notice = (await changedNotices(tx, reservationId)).find(
          (n) => n.recipient.id === recipientId,
        );
        if (!notice) return;
        await send(notice);
        const key = { reservationId, recipientId };
        const where = { reservationId_recipientId: key };
        if (notice.contact) {
          const contactId = notice.contact.id;
          await tx.packHandoverNotice.upsert({
            where,
            create: { ...key, contactId },
            update: { contactId },
          });
        } else {
          await tx.packHandoverNotice.delete({ where });
        }
      },
      { timeout: 60_000 },
    );
  }
}
