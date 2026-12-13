import {
  applyStudyProfile,
  readStudyProfile
} from '@/utils/fhir/study-profile';
import type { ResearchStudy } from 'fhir/r4';
import { describe, expect, it } from 'vitest';

const base: ResearchStudy = { resourceType: 'ResearchStudy', status: 'active' };

describe('applyStudyProfile', () => {
  const input = {
    question: 'Q?',
    ethics: 'approved' as const,
    sharesFindings: true
  };

  it('sets sponsor as a reference without display', () => {
    const a = applyStudyProfile(base, {
      ...input,
      organizationId: 'g1'
    });
    expect(a.sponsor).toEqual({ reference: 'Organization/g1' });
    expect(applyStudyProfile(base, input).sponsor).toBeUndefined();
  });

  it('strips existing principalInvestigator and sponsor displays', () => {
    const src: ResearchStudy = {
      ...base,
      principalInvestigator: {
        reference: 'PractitionerRole/pi-1',
        display: 'Dr Old'
      },
      sponsor: { reference: 'Organization/g1', display: 'G' }
    };
    const a = applyStudyProfile(src, { ...input, organizationId: 'g1' });
    expect(a.principalInvestigator).toEqual({
      reference: 'PractitionerRole/pi-1'
    });
    expect(a.sponsor).toEqual({ reference: 'Organization/g1' });
  });

  it('sets the question', () => {
    const a = applyStudyProfile(base, input);
    expect(a.objective?.[0].name).toBe('Q?');
  });

  it('preserves other fields', () => {
    const src: ResearchStudy = {
      ...base,
      title: 'T',
      note: [{ text: 'n' }],
      extension: [{ url: 'x', valueInteger: 5 }]
    };
    const a = applyStudyProfile(src, input);
    expect(a.note).toEqual([{ text: 'n' }]);
    expect(a.title).toBe('T');
    expect(a.extension?.find(e => e.url === 'x')?.valueInteger).toBe(5);
    expect(src.objective).toBeUndefined();
  });

  it('writes the question followed by non-blank extra questions', () => {
    const a = applyStudyProfile(base, {
      ...input,
      extraQuestions: ['Q2?', '  ', '', 'Q3?']
    });
    expect(a.objective).toEqual([
      { name: 'Q?' },
      { name: 'Q2?' },
      { name: 'Q3?' }
    ]);
  });

  it('keeps existing objective entries without extraQuestions', () => {
    const src: ResearchStudy = {
      ...base,
      objective: [{ name: 'Old' }, { name: 'Second' }, { name: 'Third' }]
    };
    const a = applyStudyProfile(src, input);
    expect(a.objective).toEqual([
      { name: 'Q?' },
      { name: 'Second' },
      { name: 'Third' }
    ]);
  });
});

describe('readStudyProfile', () => {
  it('reads a study without sponsor as Konsulin', () => {
    const p = readStudyProfile(base, 'k1');
    expect(p.isKonsulin).toBe(true);
    expect(p.groupName).toBeUndefined();
    expect(readStudyProfile(base, '').isKonsulin).toBe(true);
  });

  it('matches sponsor to configured org', () => {
    const own = {
      ...base,
      sponsor: { reference: 'Organization/k1', display: 'K' }
    };
    const other = {
      ...base,
      sponsor: { reference: 'Organization/g2', display: 'Group Two' }
    };
    expect(readStudyProfile(own, 'k1').isKonsulin).toBe(true);
    const p = readStudyProfile(other, 'k1');
    expect(p.isKonsulin).toBe(false);
    expect(p.groupName).toBe('Group Two');
    expect(readStudyProfile(own, '').isKonsulin).toBe(false);
  });

  it('parses a legacy study with defaults', () => {
    const p = readStudyProfile(base, 'k1');
    expect(p).toEqual({
      groupName: undefined,
      isKonsulin: true,
      leadName: undefined,
      question: undefined,
      extraQuestions: [],
      whoCanJoin: undefined,
      ethics: 'not-stated',
      ethicsReference: undefined,
      sharesFindings: false
    });
  });

  it('reads non-empty objective[1..] names as extraQuestions', () => {
    const withObjectives: ResearchStudy = {
      ...base,
      objective: [
        { name: 'First?' },
        { name: '  ' },
        { name: 'Second?' },
        { type: { text: 'no name' } }
      ]
    };
    const p = readStudyProfile(withObjectives, 'k1');
    expect(p.question).toBe('First?');
    expect(p.extraQuestions).toEqual(['Second?']);
  });
});
