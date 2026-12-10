import type { ResearchStudy } from 'fhir/r4';
import { describe, expect, it } from 'vitest';
import { FhirExtensionUrls } from '../extensions';
import { buildFindingsFeed, countThreads } from '../findings-feed';
import type { ResearchBatch } from '../research';

function notesOf(
  notes: [string, string, number?, string?][]
): NonNullable<ResearchStudy['note']> {
  return notes.map(([text, time, n, batchId]) => {
    const extension = [];
    if (n !== undefined) {
      extension.push({
        url: FhirExtensionUrls.findingParticipantCount,
        valueInteger: n
      });
    }
    if (batchId !== undefined) {
      extension.push({
        url: FhirExtensionUrls.findingBatch,
        valueReference: { reference: `PlanDefinition/${batchId}` }
      });
    }
    return {
      text,
      time,
      extension: extension.length > 0 ? extension : undefined
    };
  });
}

function study(
  id: string,
  notes: [string, string, number?, string?][]
): ResearchStudy {
  return {
    resourceType: 'ResearchStudy',
    id,
    status: 'active',
    title: `T${id}`,
    sponsor: { reference: 'Organization/g', display: 'Group' },
    note: notesOf(notes)
  };
}

function batch(id: string): ResearchBatch {
  return { id, start: '2024-01-01', end: '2024-01-31', questionnaireIds: [] };
}

describe('buildFindingsFeed', () => {
  const studies = [
    study('1', [['a', '2024-01-01T00:00:00Z', 5]]),
    study('2', [
      ['b', '2024-01-02T00:00:00Z', 50],
      ['c', '2024-01-03T00:00:00Z']
    ])
  ];
  const feed = buildFindingsFeed({
    studies,
    joinedIds: ['1'],
    floor: 10,
    konsulinOrgId: 'k'
  });

  it('puts joined first, each group newest first', () => {
    expect(feed.map(i => i.studyId)).toEqual(['1', '2', '2']);
    expect(feed.map(i => i.locked)).toEqual([false, true, true]);
    expect(feed.map(i => i.text)).toEqual(['a', '', '']);
  });

  it('sets participant count only at or above the floor', () => {
    expect(feed.map(i => i.participantCount)).toEqual([
      undefined,
      undefined,
      50
    ]);
  });

  it('carries study title and group', () => {
    expect(feed[0].studyTitle).toBe('T1');
    expect(feed[0].groupName).toBe('Group');
  });

  it('maps joined findings to their 1-based batch index', () => {
    const mapped = buildFindingsFeed({
      studies: [
        study('1', [
          ['mapped', '2024-01-05T00:00:00Z', undefined, 'b2'],
          ['legacy', '2024-01-04T00:00:00Z']
        ])
      ],
      joinedIds: ['1'],
      floor: 10,
      konsulinOrgId: 'k',
      batchesByStudy: { '1': [batch('b1'), batch('b2')] }
    });
    expect(mapped.map(i => i.batchIndex)).toEqual([2, undefined]);
    expect(mapped[0].text).toBe('mapped');
    expect(mapped[1].text).toBe('legacy');
  });

  it('locks findings of unjoined studies and drops their text', () => {
    const locked = buildFindingsFeed({
      studies: [
        study('2', [['secret', '2024-01-05T00:00:00Z', undefined, 'b1']])
      ],
      joinedIds: [],
      floor: 10,
      konsulinOrgId: 'k',
      batchesByStudy: { '2': [batch('b1')] }
    });
    expect(locked[0].locked).toBe(true);
    expect(locked[0].text).toBe('');
    expect(locked[0].batchIndex).toBe(1);
  });

  it('gives every finding of one batch the same threadId and threadSize', () => {
    const threaded = buildFindingsFeed({
      studies: [
        study('1', [
          ['first', '2024-01-03T00:00:00Z', undefined, 'b1'],
          ['second', '2024-01-02T00:00:00Z', undefined, 'b1'],
          ['third', '2024-01-01T00:00:00Z', undefined, 'b1']
        ])
      ],
      joinedIds: ['1'],
      floor: 10,
      konsulinOrgId: 'k',
      batchesByStudy: { '1': [batch('b1')] }
    });
    expect(new Set(threaded.map(i => i.threadId)).size).toBe(1);
    expect(threaded.map(i => i.threadSize)).toEqual([3, 3, 3]);
    expect(threaded.map(i => i.batchId)).toEqual(['b1', 'b1', 'b1']);
  });

  it('gives a finding without a batch a unique threadId and threadSize one', () => {
    const legacy = buildFindingsFeed({
      studies: [
        study('1', [
          ['one', '2024-01-02T00:00:00Z'],
          ['two', '2024-01-01T00:00:00Z']
        ])
      ],
      joinedIds: ['1'],
      floor: 10,
      konsulinOrgId: 'k'
    });
    expect(new Set(legacy.map(i => i.threadId)).size).toBe(2);
    expect(legacy.map(i => i.threadSize)).toEqual([1, 1]);
    expect(legacy.every(i => i.batchId === undefined)).toBe(true);
  });

  it('countThreads counts distinct threads rather than posts', () => {
    const threaded = buildFindingsFeed({
      studies: [
        study('1', [
          ['a', '2024-01-04T00:00:00Z', undefined, 'b1'],
          ['b', '2024-01-03T00:00:00Z', undefined, 'b1'],
          ['c', '2024-01-02T00:00:00Z', undefined, 'b2'],
          ['d', '2024-01-01T00:00:00Z']
        ])
      ],
      joinedIds: ['1'],
      floor: 10,
      konsulinOrgId: 'k',
      batchesByStudy: { '1': [batch('b1'), batch('b2')] }
    });
    expect(threaded).toHaveLength(4);
    expect(countThreads(threaded)).toBe(3);
  });
});
