import { NEWS } from '@libs/config/news';
import { ConflictException } from '@nestjs/common';
import type { NewsEntry } from 'shared';

import { NewsAcknowledgementService } from './news-acknowledgement.service';

jest.mock('@libs/config/news', () => ({ NEWS: [] }));

const charter: NewsEntry = {
  version: 6,
  date: '2026-12-06',
  title: 'Charte',
  content: '<p>Texte publié</p>',
  requiresAcknowledgement: true,
};

describe('mandatory news acknowledgements', () => {
  const repository = { findRecordedIds: jest.fn(), record: jest.fn() };
  const service = new NewsAcknowledgementService(repository);

  beforeEach(() => {
    NEWS.splice(0, NEWS.length, { ...charter });
    jest.resetAllMocks();
    repository.findRecordedIds.mockResolvedValue([]);
  });

  it('also serves the full catalogue anonymously without looking up confirmations', async () => {
    expect(await service.feed()).toEqual([charter]);
    expect(repository.findRecordedIds).not.toHaveBeenCalled();
  });

  it('returns optional entries without looking up events', async () => {
    NEWS.splice(
      0,
      NEWS.length,
      { ...charter, requiresAcknowledgement: false },
      {
        version: 5,
        date: '2026-12-01',
        title: 'Annonce',
        content: 'Texte',
      },
    );
    expect(await service.feed('alice')).toEqual(NEWS);
    expect(repository.findRecordedIds).not.toHaveBeenCalled();
  });

  it('keeps confirmed entries in the feed and omits their confirmation ID', async () => {
    NEWS.push({ ...charter, version: 7, content: 'Seconde charte' });
    const [first, second] = await service.feed('alice');
    await service.acknowledge('alice', first.acknowledgementId!);
    expect(repository.record).toHaveBeenCalledWith('alice', {
      ...charter,
      acknowledgementId: first.acknowledgementId,
    });

    repository.findRecordedIds.mockImplementation(async (ids: string[]) =>
      ids.filter((id) => id === first.acknowledgementId),
    );
    expect(await service.feed('alice')).toEqual([charter, second]);
    expect((await service.feed('bob')).every((entry) => entry.acknowledgementId)).toBe(true);
    await expect(service.acknowledge('bob', first.acknowledgementId!)).rejects.toThrow(
      ConflictException,
    );
    expect(repository.record).toHaveBeenCalledTimes(1);
  });

  it('requires the edited text to be shown before it can be confirmed', async () => {
    const [original] = await service.feed('alice');
    NEWS[0].content = 'Texte mis à jour';
    const [edited] = await service.feed('alice');
    expect(edited.acknowledgementId).not.toBe(original.acknowledgementId);
    await expect(service.acknowledge('alice', original.acknowledgementId!)).rejects.toThrow(
      ConflictException,
    );

    NEWS[0].requiresAcknowledgement = false;
    await expect(service.acknowledge('alice', edited.acknowledgementId!)).rejects.toThrow(
      ConflictException,
    );
    expect(repository.record).not.toHaveBeenCalled();
  });
});
