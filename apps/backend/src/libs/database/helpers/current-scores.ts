import { prisma } from '@libs/database/prisma/prisma';
import { DateValueObject } from '@libs/ddd/date.value-object';
import { reservationCostShare } from 'shared';

export const orderedParticipants = {
  orderBy: [{ joinedAt: 'asc' }, { userId: 'asc' }],
  select: { userId: true },
} satisfies import('@prisma/client').Prisma.ReservationParticipantFindManyArgs;

export async function getCurrentScores(userIds: string[]): Promise<Map<string, number>> {
  const scores = new Map<string, number>();
  if (userIds.length === 0) return scores;

  const oldestDay = DateValueObject.todayInParis().startOfDayInUTC(1 - 365);
  const reservations = await prisma.reservation.findMany({
    where: {
      startingDate: { gte: oldestDay.value },
      OR: [{ userId: { in: userIds } }, { participants: { some: { userId: { in: userIds } } } }],
    },
    select: {
      userId: true,
      manualCost: true,
      automaticCost: true,
      participants: orderedParticipants,
    },
  });
  const requested = new Set(userIds);
  for (const reservation of reservations) {
    if (!reservation.userId) continue;
    const pilots = [reservation.userId, ...reservation.participants.map((p) => p.userId)];
    const total = reservation.manualCost ?? reservation.automaticCost ?? 0;
    pilots.forEach((id, position) => {
      if (requested.has(id)) {
        scores.set(
          id,
          (scores.get(id) ?? 0) + reservationCostShare(total, pilots.length, position),
        );
      }
    });
  }
  return scores;
}
