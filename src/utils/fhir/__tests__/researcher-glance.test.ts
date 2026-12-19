import type { ResearchStudy } from 'fhir/r4';
import { describe, expect, it } from 'vitest';
import { FhirExtensionUrls } from '../extensions';
import {
  closingNext,
  findingsToWrite,
  openBatchCount,
  type GlanceStudy
} from '../researcher-glance';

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

/**
 * Builds a study whose notes carry the given findings.
 *
 * @param id - Study id.
 * @param title - Study title.
 * @param notes - Findings stored on the study.
 * @returns The ResearchStudy fixture.
 */
function mkStudy(
  id: string,
  title: string,
  notes: NoteFixture[] = []
): ResearchStudy {
  return {
    resourceType: 'ResearchStudy',
    id,
    status: 'active',
    title,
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

/**
 * Builds a glance entry from a study and its batches.
 *
 * @param id - Study id.
 * @param title - Study title.
 * @param batches - The study batches.
 * @param notes - Findings stored on the study.
 * @returns The glance study fixture.
 */
function entry(
  id: string,
  title: string,
  batches: GlanceStudy['batches'],
  notes: NoteFixture[] = []
): GlanceStudy {
  return { study: mkStudy(id, title, notes), batches };
}

describe('openBatchCount', () => {
  it('counts batches spanning today across all studies', () => {
    const studies = [
      entry('s1', 'S1', [
        batch('a', '2025-01-01', '2025-01-20'),
        batch('b', '2025-01-05', '2025-01-30')
      ]),
      entry('s2', 'S2', [batch('c', '2025-01-10', '2025-01-31')])
    ];
    expect(openBatchCount(studies, '2025-01-10')).toBe(3);
  });

  it('is zero without studies', () => {
    expect(openBatchCount([], '2025-01-10')).toBe(0);
  });
});

describe('closingNext', () => {
  it('returns the soonest-closing open batch with its days left and study', () => {
    const studies = [
      entry('s1', 'Sleep and Mood', [batch('a', '2025-01-01', '2025-01-30')]),
      entry('s2', 'Screen Time', [batch('b', '2025-01-05', '2025-01-17')])
    ];
    expect(closingNext(studies, '2025-01-10')).toEqual({
      closesOn: '2025-01-17',
      daysLeft: 7,
      studyId: 's2',
      title: 'Screen Time'
    });
  });

  it('returns the next opening date when no batch is open', () => {
    const studies = [
      entry('s1', 'Sleep and Mood', [
        batch('a', '2025-03-01', '2025-03-20'),
        batch('b', '2025-02-01', '2025-02-20')
      ])
    ];
    expect(closingNext(studies, '2025-01-10')).toEqual({
      opensOn: '2025-02-01',
      studyId: 's1',
      title: 'Sleep and Mood',
      batchIndex: 2
    });
  });

  it('returns null without open or upcoming batches', () => {
    const studies = [
      entry('s1', 'Sleep and Mood', [batch('a', '2024-01-01', '2024-01-20')])
    ];
    expect(closingNext(studies, '2025-01-10')).toBeNull();
    expect(closingNext([], '2025-01-10')).toBeNull();
  });
});

describe('findingsToWrite', () => {
  it('counts closed batches owing a finding across studies and reports the oldest', () => {
    const studies = [
      entry(
        's1',
        'Sleep and Mood',
        [
          batch('a', '2025-01-01', '2025-01-05'),
          batch('b', '2025-01-06', '2025-01-20')
        ],
        [{ text: 'x', time: '2025-01-07T00:00:00Z', batchId: 'a' }]
      ),
      entry(
        's2',
        'Screen Time',
        [
          batch('c', '2024-12-01', '2024-12-15'),
          batch('d', '2025-01-01', '2025-01-09')
        ],
        []
      )
    ];
    expect(findingsToWrite(studies, '2025-01-25')).toEqual({
      count: 3,
      oldest: {
        studyId: 's2',
        title: 'Screen Time',
        batchIndex: 1,
        closedOn: '2024-12-15'
      }
    });
  });

  it('excludes closed batches already carrying a finding or a later legacy note', () => {
    const studies = [
      entry(
        's1',
        'Sleep and Mood',
        [batch('a', '2025-01-01', '2025-01-05')],
        [{ text: 'legacy', time: '2025-01-06T00:00:00Z' }]
      ),
      entry(
        's2',
        'Screen Time',
        [batch('b', '2025-01-01', '2025-01-05')],
        [{ text: 'x', time: '2025-01-06T00:00:00Z', batchId: 'b' }]
      )
    ];
    expect(findingsToWrite(studies, '2025-01-25')).toEqual({ count: 0 });
  });

  it('ignores batches that are open or upcoming', () => {
    const studies = [
      entry('s1', 'Sleep and Mood', [
        batch('a', '2025-01-20', '2025-01-30'),
        batch('b', '2025-02-01', '2025-02-20')
      ])
    ];
    expect(findingsToWrite(studies, '2025-01-25')).toEqual({ count: 0 });
  });
});
