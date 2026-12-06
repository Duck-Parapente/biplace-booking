import { prisma } from '@libs/database/prisma/prisma';
import { NewsAcknowledgementRepositoryPort } from '@modules/user/domain/ports/news-acknowledgement.repository.port';
import { Injectable } from '@nestjs/common';
import type { PendingNewsEntry } from 'shared';

@Injectable()
export class NewsAcknowledgementRepository implements NewsAcknowledgementRepositoryPort {
  async findRecordedIds(ids: string[]): Promise<string[]> {
    const events = await prisma.event.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    });
    return events.map(({ id }) => id);
  }

  async record(userId: string, { acknowledgementId, ...news }: PendingNewsEntry): Promise<void> {
    // The primary key also protects retries and simultaneous confirmations from two tabs.
    await prisma.event.createMany({
      data: {
        id: acknowledgementId,
        name: 'NewsAcknowledged',
        aggregateId: userId,
        metadata: { userId },
        payload: { news },
      },
      skipDuplicates: true,
    });
  }
}
