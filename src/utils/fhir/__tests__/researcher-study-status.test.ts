import type { ResearchStudy } from 'fhir/r4';
import { describe, expect, it } from 'vitest';
import { FhirExtensionUrls } from '../extensions';
import { researcherStudyStatus } from '../researcher-study-status';

const batch = (id: string, start: string, end: string) => ({
  id,
  start,
  end,
  questionnaireIds: ['q']
});

interface NoteFixture {
  text: string;
  time: string;
  batchId?: string;
}

function mk(notes: NoteFixture[] = []): ResearchStudy {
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

describe('researcherStudyStatus', () => {
  it('ended batch without a mapped finding yields finding-due with its index', () => {
    const batches = [
      batch('a', '2025-01-01', '2025-01-05'),
      batch('b', '2025-01-08', '2025-01-20')
    ];
    expect(researcherStudyStatus(mk(), batches, '2025-01-10')).toEqual({
      kind: 'finding-due',
      batchIndex: 0
    });
  });

  it('finding-due with the first closed batch even when a later batch is mapped', () => {
    const batches = [
      batch('a', '2025-01-01', '2025-01-05'),
      batch('b', '2025-01-08', '2025-01-20'),
      batch('c', '2025-02-01', '2025-02-10')
    ];
    const study = mk([
      { text: 'x', time: '2025-02-05T00:00:00Z', batchId: 'c' }
    ]);
    expect(researcherStudyStatus(study, batches, '2025-02-15')).toEqual({
      kind: 'finding-due',
      batchIndex: 0
    });
  });

  it('open when every closed batch has a mapped finding', () => {
    const batches = [
      batch('a', '2025-01-01', '2025-01-05'),
      batch('b', '2025-01-08', '2025-01-20')
    ];
    const study = mk([
      { text: 'x', time: '2025-01-06T00:00:00Z', batchId: 'a' }
    ]);
    expect(researcherStudyStatus(study, batches, '2025-01-10')).toEqual({
      kind: 'open',
      closesOn: '2025-01-20'
    });
  });

  it('open picks the earliest closing batch', () => {
    const batches = [
      batch('a', '2025-01-01', '2025-01-30'),
      batch('b', '2025-01-05', '2025-01-20')
    ];
    const study = mk([
      { text: 'x', time: '2025-01-06T00:00:00Z', batchId: 'a' }
    ]);
    expect(researcherStudyStatus(study, batches, '2025-01-10')).toEqual({
      kind: 'open',
      closesOn: '2025-01-20'
    });
  });

  it('upcoming with the earliest opening batch', () => {
    const batches = [
      batch('a', '2025-02-05', '2025-02-20'),
      batch('b', '2025-02-01', '2025-02-20')
    ];
    expect(researcherStudyStatus(mk(), batches, '2025-01-10')).toEqual({
      kind: 'upcoming',
      opensOn: '2025-02-01'
    });
  });

  it('finished when all batches closed with mapped findings', () => {
    const batches = [
      batch('a', '2025-01-01', '2025-01-05'),
      batch('b', '2025-01-08', '2025-01-20')
    ];
    const study = mk([
      { text: 'x', time: '2025-01-06T00:00:00Z', batchId: 'a' },
      { text: 'y', time: '2025-01-21T00:00:00Z', batchId: 'b' }
    ]);
    expect(researcherStudyStatus(study, batches, '2025-02-10')).toEqual({
      kind: 'finished'
    });
  });

  it('a legacy unmapped note dated after a closed batch end clears that batch', () => {
    const batches = [
      batch('a', '2025-01-01', '2025-01-05'),
      batch('b', '2025-01-08', '2025-01-20')
    ];
    const study = mk([{ text: 'legacy', time: '2025-01-06T00:00:00Z' }]);
    expect(researcherStudyStatus(study, batches, '2025-01-10')).toEqual({
      kind: 'open',
      closesOn: '2025-01-20'
    });
  });

  it('a legacy unmapped note on the batch end day does not clear it', () => {
    const batches = [batch('a', '2025-01-01', '2025-01-05')];
    const study = mk([{ text: 'legacy', time: '2025-01-05T00:00:00Z' }]);
    expect(researcherStudyStatus(study, batches, '2025-01-10')).toEqual({
      kind: 'finding-due',
      batchIndex: 0
    });
  });

  it('finished without batches', () => {
    expect(researcherStudyStatus(mk(), [], '2025-01-10')).toEqual({
      kind: 'finished'
    });
  });
});
