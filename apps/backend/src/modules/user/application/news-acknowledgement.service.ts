import { createHash } from 'node:crypto';

import { NEWS } from '@libs/config/news';
import { NewsAcknowledgementRepositoryPort } from '@modules/user/domain/ports/news-acknowledgement.repository.port';
import { ConflictException, Injectable } from '@nestjs/common';
import type { NewsFeedEntry, PendingNewsEntry } from 'shared';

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

  async feed(userId?: string): Promise<NewsFeedEntry[]> {
    if (!userId) return NEWS;

    const required = this.requiredFor(userId);
    if (!required.length) return NEWS;

    const recorded = new Set(
      await this.repository.findRecordedIds(required.map((entry) => entry.acknowledgementId)),
    );
    const pending = new Map(
      required
        .filter((entry) => !recorded.has(entry.acknowledgementId))
        .map((entry) => [entry.version, entry]),
    );
    return NEWS.map((entry) => pending.get(entry.version) ?? entry);
  }

  async acknowledge(userId: string, id: string): Promise<void> {
    const entry = this.requiredFor(userId).find((news) => news.acknowledgementId === id);
    if (!entry) throw new ConflictException('Cette nouveauté n’est plus à confirmer.');

    await this.repository.record(userId, entry);
  }
}
