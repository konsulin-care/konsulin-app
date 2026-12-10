import type { ResearchStudy } from 'fhir/r4';
import { describe, expect, it } from 'vitest';
import { FhirExtensionUrls } from '../extensions';
import { appendFinding, readFindings, updateFinding } from '../study-findings';

const base: ResearchStudy = {
  resourceType: 'ResearchStudy',
  status: 'active',
  note: [{ text: 'old', time: '2024-01-01T00:00:00Z' }]
};

describe('study-findings', () => {
  it('appendFinding without batchId appends an unmapped note', () => {
    const out = appendFinding(base, {
      text: 'new',
      time: '2024-02-01T00:00:00Z',
      authorReference: 'Practitioner/1',
      authorDisplay: 'Dr A',
      participantCount: 12
    });
    expect(out.note).toHaveLength(2);
    const appended = out.note?.[1];
    expect(appended?.id).toBeDefined();
    expect(appended?.authorReference?.reference).toBe('Practitioner/1');
    expect(readFindings(out)[0]).toEqual({
      id: appended?.id,
      text: 'new',
      time: '2024-02-01T00:00:00Z',
      authorName: 'Dr A',
      participantCount: 12,
      batchId: undefined,
      edited: false
    });
  });

  it('readFindings returns every note mapped to the same batch, newest first', () => {
    const first = appendFinding(base, {
      text: 'first',
      time: '2024-02-01T00:00:00Z',
      authorReference: 'Practitioner/1',
      batchId: 'b1'
    });
    const second = appendFinding(first, {
      text: 'second',
      time: '2024-03-01T00:00:00Z',
      authorReference: 'Practitioner/2',
      batchId: 'b1'
    });

    const findings = readFindings(second);
    const thread = findings.filter(f => f.batchId === 'b1');
    expect(thread.map(f => f.text)).toEqual(['second', 'first']);
    expect(thread.every(f => Boolean(f.id))).toBe(true);
    expect(new Set(thread.map(f => f.id)).size).toBe(2);
    expect(readFindings(second).map(f => f.id)).toEqual(
      findings.map(f => f.id)
    );
  });

  it('appendFinding adds a second note to a batch', () => {
    const first = appendFinding(base, {
      text: 'first',
      time: '2024-02-01T00:00:00Z',
      authorReference: 'Practitioner/1',
      batchId: 'b1'
    });
    const out = appendFinding(first, {
      text: 'second',
      time: '2024-03-01T00:00:00Z',
      authorReference: 'Practitioner/1',
      batchId: 'b1'
    });

    expect(out.note).toHaveLength(3);
    expect(out.note?.[1].text).toBe('first');
    expect(out.note?.[2].text).toBe('second');
    expect(out.note?.[1].id).not.toBe(out.note?.[2].id);
  });

  it('updateFinding replaces the note matched by id and marks it edited', () => {
    const first = appendFinding(base, {
      text: 'first',
      time: '2024-02-01T00:00:00Z',
      authorReference: 'Practitioner/1',
      batchId: 'b1'
    });
    const withOther = appendFinding(first, {
      text: 'other',
      time: '2024-03-01T00:00:00Z',
      authorReference: 'Practitioner/2',
      batchId: 'b2'
    });
    const target = readFindings(withOther).find(f => f.batchId === 'b1');
    if (!target) throw new Error('expected a b1 finding');

    const out = updateFinding(
      withOther,
      {
        text: 'edited',
        time: '2024-04-01T00:00:00Z',
        authorReference: 'Practitioner/1',
        batchId: 'b1'
      },
      target.id
    );

    expect(out.note).toHaveLength(3);
    expect(out.note?.[0]).toEqual(base.note?.[0]);
    expect(out.note?.[1]).toEqual({
      id: target.id,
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
    expect(out.note?.[2]).toEqual(withOther.note?.[2]);

    const finding = readFindings(out).find(f => f.id === target.id);
    expect(finding?.text).toBe('edited');
    expect(finding?.time).toBe('2024-04-01T00:00:00Z');
    expect(finding?.edited).toBe(true);
  });

  it('readFindings leaves legacy notes unmapped and unedited', () => {
    const legacy = readFindings(base)[0];
    expect(legacy.id).toBe('note-0');
    expect(legacy.batchId).toBeUndefined();
    expect(legacy.edited).toBe(false);
  });
});
