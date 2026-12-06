import { prisma } from '@libs/database/prisma/prisma';
import { DateValueObject } from '@libs/ddd/date.value-object';

export async function getCurrentScores(userIds: string[]): Promise<Map<string, number>> {
  if (userIds.length === 0) return new Map();

  // Reservation dates are calendar days stored at midnight UTC. A cost expires
  // at midnight in Paris 365 days after the reservation's starting day.
  const oldestDay = DateValueObject.todayInParis().startOfDayInUTC(1 - 365);
  const rows = await prisma.$queryRaw<{ userId: string; score: bigint }[]>`
    SELECT "userId", SUM(COALESCE("manualCost", "automaticCost", 0)) AS score
    FROM "Reservation"
    WHERE "userId" = ANY(${userIds}::text[])
      AND "startingDate" >= ${oldestDay.value}
    GROUP BY "userId"
  `;
  return new Map(rows.map(({ userId, score }) => [userId, Number(score)]));
}
