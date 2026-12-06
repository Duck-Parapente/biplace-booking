import { createHash } from 'node:crypto';

import { NewsAcknowledgementRepositoryPort } from '@modules/user/domain/ports/news-acknowledgement.repository.port';
import { ConflictException, Injectable } from '@nestjs/common';
import { NEWS, PendingNewsEntry } from 'shared';

@Injectable()
export class NewsAcknowledgementService {
  constructor(private readonly repository: NewsAcknowledgementRepositoryPort) {}

  private requiredFor(userId: string): PendingNewsEntry[] {
    return NEWS.filter((entry) => entry.requiresAcknowledgement).map((entry) => ({
      ...entry,
      acknowledgementId: createHash('sha256')
        .update(
          JSON.stringify([
            'NewsAcknowledged',
            userId,
            entry.version,
            entry.date,
            entry.title,
            entry.content,
          ]),
        )
        .digest('hex'),
    }));
  }

  async pending(userId: string): Promise<PendingNewsEntry[]> {
    const required = this.requiredFor(userId);
    if (!required.length) return [];

    const recorded = await this.repository.findRecordedIds(
      required.map((entry) => entry.acknowledgementId),
    );
    return required.filter((entry) => !recorded.includes(entry.acknowledgementId));
  }

  async acknowledge(userId: string, id: string): Promise<void> {
    const entry = this.requiredFor(userId).find((news) => news.acknowledgementId === id);
    if (!entry) throw new ConflictException('Cette nouveauté n’est plus à confirmer.');

    await this.repository.record(userId, entry);
  }
}
