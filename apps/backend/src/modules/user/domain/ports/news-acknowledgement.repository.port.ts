import type { PendingNewsEntry } from 'shared';

export abstract class NewsAcknowledgementRepositoryPort {
  abstract findRecordedIds(ids: string[]): Promise<string[]>;
  abstract record(userId: string, entry: PendingNewsEntry): Promise<void>;
}
