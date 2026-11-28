import type { ResearchStudy } from 'fhir/r4';
import { describe, expect, it } from 'vitest';
import { FhirExtensionUrls } from '../extensions';
import type { ResearchBatch } from '../research';
import { summarizeStudyCard } from '../researcher-card-summary';

const batch = (id: string, start: string, end: string): ResearchBatch => ({
  id,
  start,
  end,
  questionnaireIds: ['q']
});

function mk(
  notes: { text: string; time: string; batchId?: string }[] = []
): ResearchStudy {
  return {
    resourceType: 'ResearchStudy',
    status: 'active',
    note: notes.map(n => ({
      text: n.text,
      time: n.time,
      ...(n.batchId
        ? {
            extension: [
              {
                url: FhirExtensionUrls.findingBatch,
                valueReference: { reference: `PlanDefinition/${n.batchId}` }
              }
            ]
          }
        : {})
    }))
  } as ResearchStudy;
}

describe('summarizeStudyCard', () => {
  it('reports an open batch line with its index, total and closing date', () => {
    const batches = [
      batch('a', '2025-01-01', '2025-01-05'),
      batch('b', '2025-01-08', '2025-01-20'),
      batch('c', '2025-02-01', '2025-02-10')
    ];
    expect(summarizeStudyCard(mk(), batches, '2025-01-10').batchLine).toEqual({
      kind: 'open',
      index: 2,
      total: 3,
      date: '2025-01-20'
    });
  });

  it('picks the earliest closing batch when several are open', () => {
    const batches = [
      batch('a', '2025-01-01', '2025-01-30'),
      batch('b', '2025-01-05', '2025-01-20')
    ];
    expect(summarizeStudyCard(mk(), batches, '2025-01-10').batchLine).toEqual({
      kind: 'open',
      index: 2,
      total: 2,
      date: '2025-01-20'
    });
  });

  it('reports the next upcoming batch opening date', () => {
    const batches = [
      batch('a', '2025-02-05', '2025-02-20'),
      batch('b', '2025-02-01', '2025-02-20')
    ];
    expect(summarizeStudyCard(mk(), batches, '2025-01-10').batchLine).toEqual({
      kind: 'upcoming',
      index: 2,
      total: 2,
      date: '2025-02-01'
    });
  });

  it('reports closed when all batches ended and none without batches', () => {
    const batches = [
      batch('a', '2025-01-01', '2025-01-05'),
      batch('b', '2025-01-08', '2025-01-20')
    ];
    expect(summarizeStudyCard(mk(), batches, '2025-02-10').batchLine).toEqual({
      kind: 'closed',
      total: 2
    });
    expect(summarizeStudyCard(mk(), [], '2025-02-10').batchLine).toEqual({
      kind: 'none'
    });
  });

  it('counts batches with a mapped finding', () => {
    const batches = [
      batch('a', '2025-01-01', '2025-01-05'),
      batch('b', '2025-01-08', '2025-01-20'),
      batch('c', '2025-02-01', '2025-02-10')
    ];
    const study = mk([
      { text: 'x', time: '2025-01-06T00:00:00Z', batchId: 'a' },
      { text: 'y', time: '2025-01-21T00:00:00Z', batchId: 'c' },
      { text: 'legacy', time: '2025-01-22T00:00:00Z' }
    ]);
    const summary = summarizeStudyCard(study, batches, '2025-01-30');
    expect(summary.findingBatchIds).toEqual(['a', 'c']);
    expect(summary.findingsPosted).toBe(2);
    expect(summary.findingsTotal).toBe(3);
  });

  it('returns the open batch with its 1-based index and null when none is open', () => {
    const batches = [
      batch('a', '2025-01-01', '2025-01-05'),
      batch('b', '2025-01-08', '2025-01-20')
    ];
    expect(summarizeStudyCard(mk(), batches, '2025-01-10').focusBatch).toEqual({
      batch: batches[1],
      index: 2
    });
    expect(
      summarizeStudyCard(mk(), batches, '2025-02-10').focusBatch
    ).toBeNull();
  });
});
