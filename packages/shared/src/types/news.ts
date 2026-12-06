export interface NewsEntry {
  version: number;
  date: string;
  title: string;
  content: string;
  requiresAcknowledgement?: boolean;
}

export interface NewsFeedEntry extends NewsEntry {
  acknowledgementId?: string;
}

export interface PendingNewsEntry extends NewsEntry {
  acknowledgementId: string;
}
