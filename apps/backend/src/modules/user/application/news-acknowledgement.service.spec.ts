import { ConflictException } from '@nestjs/common';
import { NEWS, NewsEntry } from 'shared';

import { NewsAcknowledgementService } from './news-acknowledgement.service';

jest.mock('shared', () => ({ NEWS: [] }));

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

  it('skips entries without an active requirement', async () => {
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
    expect(await service.pending('alice')).toEqual([]);
    expect(repository.findRecordedIds).not.toHaveBeenCalled();
  });

  it('only removes previously recorded confirmations for this account and content', async () => {
    NEWS.push({ ...charter, version: 7, content: 'Seconde charte' });
    const [first, second] = await service.pending('alice');
    await service.acknowledge('alice', first.acknowledgementId);
    expect(repository.record).toHaveBeenCalledWith('alice', {
      ...charter,
      acknowledgementId: first.acknowledgementId,
    });

    repository.findRecordedIds.mockImplementation(async (ids: string[]) =>
      ids.filter((id) => id === first.acknowledgementId),
    );
    expect(await service.pending('alice')).toEqual([second]);
    expect(await service.pending('bob')).toHaveLength(2);
    await expect(service.acknowledge('bob', first.acknowledgementId)).rejects.toThrow(
      ConflictException,
    );
    expect(repository.record).toHaveBeenCalledTimes(1);
  });

  it('requires the edited text to be shown before it can be confirmed', async () => {
    const [original] = await service.pending('alice');
    NEWS[0].content = 'Texte mis à jour';
    const [edited] = await service.pending('alice');
    expect(edited.acknowledgementId).not.toBe(original.acknowledgementId);
    await expect(service.acknowledge('alice', original.acknowledgementId)).rejects.toThrow(
      ConflictException,
    );

    NEWS[0].requiresAcknowledgement = false;
    await expect(service.acknowledge('alice', edited.acknowledgementId)).rejects.toThrow(
      ConflictException,
    );
    expect(repository.record).not.toHaveBeenCalled();
  });
});
