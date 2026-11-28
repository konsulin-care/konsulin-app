import type { ResearchStudy } from 'fhir/r4';
import { describe, expect, it } from 'vitest';
import { FhirExtensionUrls } from '../extensions';
import { appendFinding, readFindings, upsertFinding } from '../study-findings';

const base: ResearchStudy = {
  resourceType: 'ResearchStudy',
  status: 'active',
  note: [{ text: 'old', time: '2024-01-01T00:00:00Z' }]
};

describe('study-findings', () => {
  it('appendFinding adds a note and keeps existing notes', () => {
    const out = appendFinding(base, {
      text: 'new',
      time: '2024-02-01T00:00:00Z',
      authorReference: 'Practitioner/1',
      authorDisplay: 'Dr A',
      participantCount: 12
    });
    expect(out.note).toHaveLength(2);
    expect(out.note?.[1].authorReference?.reference).toBe('Practitioner/1');
    expect(readFindings(out)[0]).toEqual({
      text: 'new',
      time: '2024-02-01T00:00:00Z',
      authorName: 'Dr A',
      participantCount: 12,
      batchId: undefined,
      edited: false
    });
  });

  it('readFindings returns newest first', () => {
    const out = appendFinding(base, {
      text: 'new',
      time: '2024-02-01T00:00:00Z',
      authorReference: 'Practitioner/1',
      participantCount: 3
    });
    expect(readFindings(out).map(f => f.text)).toEqual(['new', 'old']);
  });

  it('yields undefined count without the extension', () => {
    expect(readFindings(base)[0].participantCount).toBeUndefined();
  });

  it('upsertFinding appends a note carrying the findingBatch reference', () => {
    const out = upsertFinding(base, {
      text: 'new',
      time: '2024-02-01T00:00:00Z',
      authorReference: 'Practitioner/1',
      batchId: 'b1'
    });
    expect(out.note).toHaveLength(2);
    expect(out.note?.[1].extension).toContainEqual({
      url: FhirExtensionUrls.findingBatch,
      valueReference: { reference: 'PlanDefinition/b1' }
    });
    expect(readFindings(out)[0]).toEqual({
      text: 'new',
      time: '2024-02-01T00:00:00Z',
      authorName: undefined,
      participantCount: undefined,
      batchId: 'b1',
      edited: false
    });
  });

  it('upsertFinding replaces the note mapped to the same batch in place', () => {
    const first = upsertFinding(base, {
      text: 'first',
      time: '2024-02-01T00:00:00Z',
      authorReference: 'Practitioner/1',
      batchId: 'b1'
    });
    const withOther = upsertFinding(first, {
      text: 'other',
      time: '2024-03-01T00:00:00Z',
      authorReference: 'Practitioner/2',
      batchId: 'b2'
    });
    const out = upsertFinding(withOther, {
      text: 'edited',
      time: '2024-04-01T00:00:00Z',
      authorReference: 'Practitioner/1',
      batchId: 'b1'
    });
    expect(out.note).toHaveLength(3);
    expect(out.note?.[1]).toEqual({
      text: 'edited',
      time: '2024-04-01T00:00:00Z',
      authorReference: {
        reference: 'Practitioner/1',
        display: undefined
      },
      extension: [
        {
          url: FhirExtensionUrls.findingBatch,
          valueReference: { reference: 'PlanDefinition/b1' }
        },
        {
          url: FhirExtensionUrls.findingEdited,
          valueBoolean: true
        }
      ]
    });
    expect(out.note?.[0]).toEqual(base.note?.[0]);
    expect(out.note?.[2]).toEqual(withOther.note?.[2]);
    const finding = readFindings(out).find(f => f.batchId === 'b1');
    expect(finding?.text).toBe('edited');
    expect(finding?.time).toBe('2024-04-01T00:00:00Z');
    expect(finding?.edited).toBe(true);
  });

  it('readFindings leaves legacy notes unmapped and unedited', () => {
    const [legacy] = readFindings(base);
    expect(legacy.batchId).toBeUndefined();
    expect(legacy.edited).toBe(false);
  });
});
