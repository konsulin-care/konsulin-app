'use client';

import { useTranslations } from '@/i18n';
import {
  interpret,
  type InstrumentCoding,
  type ScaleReading
} from '@/lib/interpretation';
import { DEFAULT_REGISTRY } from '@/lib/interpretation/instruments';
import type { TrendState } from '@/utils/fhir/report';
import { parseDimensionScores, type ScoreDimension } from '@/utils/fhir/scores';
import type { QuestionnaireResponse } from 'fhir/r4';
import { useState } from 'react';

import { ScoreGauge, type GaugeBand } from './score-gauge';

/** Props for {@link ResultCard}. */
export interface ResultCardProps {
  questionnaireId: string;
  title: string;
  response: QuestionnaireResponse;
  instrument: InstrumentCoding | null;
  trend: TrendState;
  baselineCompareLabel?: string | null;
}

/** One dimension row: label, score, banded gauge and band reading. */
function DimensionBlock({
  dimension,
  scale
}: Readonly<{ dimension: ScoreDimension; scale?: ScaleReading }>) {
  const t = useTranslations('common');
  const tI = useTranslations('interpretation');
  const [open, setOpen] = useState(false);

  const reference = scale?.max ?? dimension.reference;
  const bands: GaugeBand[] | undefined = scale?.bands.map(band => ({
    id: band.id,
    min: band.min,
    max: band.max,
    label: band.shortKey ? tI(band.shortKey) : undefined
  }));
  return (
    <div data-link-id={dimension.linkId}>
      <span className='text-charcoal-700 text-xs'>
        {scale ? tI(scale.labelKey) : dimension.name}
      </span>
      <p data-testid='report-result-score'>
        <span className='text-3xl font-bold'>{dimension.raw}</span>
        <span className='text-muted-foreground text-sm'>/{reference}</span>
      </p>
      <ScoreGauge
        value={dimension.raw}
        min={scale?.min ?? 0}
        max={reference}
        bands={bands}
        activeBandId={scale?.band ?? undefined}
      />
      {scale?.titleKey && scale.bodyKey && (
        <div data-testid='report-result-reading' className='mt-2 space-y-1'>
          <p className='text-foreground text-sm font-bold'>
            {tI(scale.titleKey)}
          </p>
          <button
            type='button'
            aria-expanded={open}
            onClick={() => setOpen(value => !value)}
            className='text-charcoal-700 text-xs underline'
          >
            {t('report.what_this_means')}
          </button>
          {open && (
            <p className='text-muted-foreground text-sm'>{tI(scale.bodyKey)}</p>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * One questionnaire result card: interpretation flags, dimension scores with
 * banded gauges and a collapsible band explanation, then the combined reading
 * and notes.
 *
 * @param props - Questionnaire identity, response, instrument and trend state.
 * @returns The result card article.
 */
export function ResultCard({
  questionnaireId,
  title,
  response,
  instrument
}: Readonly<ResultCardProps>) {
  const tI = useTranslations('interpretation');
  const dimensions = parseDimensionScores(response);
  const reading = interpret(response, instrument, DEFAULT_REGISTRY);
  const scaleByLinkId = new Map(
    (reading?.scales ?? []).map(scale => [scale.linkId, scale])
  );

  return (
    <article
      id={`result-${questionnaireId}`}
      data-testid='report-result-card'
      data-questionnaire-id={questionnaireId}
      className='border-border bg-card scroll-mt-24 rounded-xl border p-4'
    >
      <h3 className='text-foreground mb-3 text-sm font-bold'>{title}</h3>

      {reading?.flagKeys.map(flagKey => (
        <div
          key={flagKey}
          role='alert'
          data-testid='report-result-flag'
          className='bg-warning-tint text-warning-deep mb-3 rounded-lg p-3 text-sm'
        >
          {tI(flagKey)}
        </div>
      ))}

      <div className='space-y-4'>
        {dimensions.map(dimension => (
          <DimensionBlock
            key={dimension.linkId}
            dimension={dimension}
            scale={scaleByLinkId.get(dimension.linkId)}
          />
        ))}
      </div>

      {reading?.combined && (
        <div data-testid='report-result-combined' className='mt-3 space-y-1'>
          <p className='text-foreground text-sm font-bold'>
            {tI(reading.combined.titleKey)}
          </p>
          <p className='text-muted-foreground text-sm'>
            {tI(reading.combined.bodyKey)}
          </p>
        </div>
      )}

      {reading?.noteKeys.map(noteKey => (
        <p
          key={noteKey}
          data-testid='report-result-note'
          className='text-muted-foreground mt-3 text-xs'
        >
          {tI(noteKey)}
        </p>
      ))}
    </article>
  );
}
