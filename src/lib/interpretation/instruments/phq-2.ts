import type { InstrumentDefinition } from '../types';

/**
 * PHQ-2 depression screening instrument definition (version 1).
 *
 * The total scale spans 0-6. A score of 3 or more meets the screening cut-off
 * described by Kroenke et al. (2003), so it maps to the elevated band; this is
 * a screen, not a diagnosis.
 */
export const PHQ_2: InstrumentDefinition = {
  code: 'phq-2',
  version: '1',
  scales: [
    {
      linkId: 'score',
      min: 0,
      max: 6,
      bands: [
        { id: 'low', min: 0 },
        { id: 'elevated', min: 3 }
      ]
    }
  ]
} satisfies InstrumentDefinition;
