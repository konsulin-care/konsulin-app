import type { InstrumentDefinition } from '../types';

/**
 * WHO-5 well-being instrument definition (version 1).
 *
 * The raw total spans 0-25; multiply by 4 for a percentage. A score of 12 or
 * less (50% or less) indicates reduced well-being, and 7 or less (28% or less)
 * suggests a depression screen (Topp et al. 2015). This is not a diagnosis.
 */
export const WHO_5: InstrumentDefinition = {
  code: 'who-5',
  version: '1',
  scales: [
    {
      linkId: 'total',
      min: 0,
      max: 25,
      bands: [
        { id: 'poor', min: 0 },
        { id: 'reduced', min: 8 },
        { id: 'good', min: 13 }
      ]
    }
  ]
} satisfies InstrumentDefinition;
