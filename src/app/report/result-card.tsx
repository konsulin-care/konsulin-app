'use client';

import { useTranslations } from '@/i18n';
import {
  interpret,
  type InstrumentCoding,
  type ScaleReading
} from '@/lib/interpretation';
import { DEFAULT_REGISTRY } from '@/lib/interpretation/instruments';
import {
  trendDirection,
  type TrendDirection,
  type TrendState
} from '@/utils/fhir/report';
import { parseDimensionScores, type ScoreDimension } from '@/utils/fhir/scores';
import type { QuestionnaireResponse } from 'fhir/r4';
import { useState } from 'react';

import { DimensionHistory } from './dimension-history';
import { ScoreGauge, type GaugeBand } from './score-gauge';

/** Neutral glyph per trend direction; arrows only, no valence. */
const DIRECTION_GLYPH = {
  up: '▲',
  down: '▼',
  same: '='
} as const satisfies Record<TrendDirection, string>;

/** i18n key per trend direction for the delta marker's aria-label. */
const DIRECTION_LABEL_KEY = {
  up: 'report.trend_up',
  down: 'report.trend_down',
  same: 'report.trend_same'
} as const satisfies Record<TrendDirection, string>;

/** Props for {@link ResultCard}. */
export interface ResultCardProps {
  questionnaireId: string;
  title: string;
  response: QuestionnaireResponse;
  instrument: InstrumentCoding | null;
  trend: TrendState;
  baselineCompareLabel?: string | null;
}

/** Builds the gauge bands for a scale reading, if it has any. */
function gaugeBandsOf(
  scale: ScaleReading | undefined,
  tI: (key: string) => string
): GaugeBand[] | undefined {
  return scale?.bands.map(band => ({
    id: band.id,
    min: band.min,
    max: band.max,
    label: band.shortKey ? tI(band.shortKey) : undefined
  }));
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
  const bands = gaugeBandsOf(scale, tI);
  return (
    <div data-link-id={dimension.linkId}>
      <span className='text-charcoal-700 text-xs'>
        {scale ? tI(scale.labelKey) : dimension.name}
      </span>
      <p data-testid='report-result-score'>
        <span className='text-metric tabular-nums'>{dimension.raw}</span>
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

/** One compact dimension row for a multi-dimension instrument. */
function DimensionRow({
  dimension,
  scale,
  previous
}: Readonly<{
  dimension: ScoreDimension;
  scale?: ScaleReading;
  previous?: ScoreDimension;
}>) {
  const t = useTranslations('common');
  const tI = useTranslations('interpretation');

  const reference = scale?.max ?? dimension.reference;
  const bands = gaugeBandsOf(scale, tI);
  const direction = previous
    ? trendDirection(previous.raw, dimension.raw)
    : null;

  return (
    <div
      data-testid='report-dimension-row'
      data-link-id={dimension.linkId}
      className='space-y-1'
    >
      <div className='flex items-baseline justify-between gap-2'>
        <span className='text-charcoal-700 text-xs'>
          {scale ? tI(scale.labelKey) : dimension.name}
        </span>
        <span data-testid='report-dimension-value'>
          <span className='text-base font-semibold'>{dimension.raw}</span>
          <span className='text-muted-foreground text-xs'>/{reference}</span>
          {direction && (
            <span
              data-testid='report-dimension-delta'
              data-direction={direction}
              role='img'
              aria-label={t(DIRECTION_LABEL_KEY[direction])}
              className='text-muted-foreground ml-1'
            >
              {DIRECTION_GLYPH[direction]}
            </span>
          )}
        </span>
      </div>
      <ScoreGauge
        size='sm'
        value={dimension.raw}
        min={scale?.min ?? 0}
        max={reference}
        bands={bands}
        activeBandId={scale?.band ?? undefined}
      />
    </div>
  );
}

/**
 * One questionnaire result card: interpretation flags, dimension scores with
 * banded gauges and a collapsible band explanation, then the combined reading,
 * notes, baseline chip and optional dimension history.
 *
 * @param props - Questionnaire identity, response, instrument, trend state and
 * optional baseline comparison label.
 * @returns The result card article.
 */
export function ResultCard({
  questionnaireId,
  title,
  response,
  instrument,
  trend,
  baselineCompareLabel = null
}: Readonly<ResultCardProps>) {
  const t = useTranslations('common');
  const tI = useTranslations('interpretation');
  const [historyOpen, setHistoryOpen] = useState(false);
  const dimensions = parseDimensionScores(response);
  const reading = interpret(response, instrument, DEFAULT_REGISTRY);
  const scaleByLinkId = new Map(
    (reading?.scales ?? []).map(scale => [scale.linkId, scale])
  );

  const rows = trend.kind === 'trend' ? trend.rows : [];
  const latestRow = rows.at(-1);
  const previousRow = rows.at(-2);
  const previousDimensionOf = (
    dimension: ScoreDimension
  ): ScoreDimension | undefined => {
    if (!latestRow || !previousRow) return undefined;
    const isLatest = latestRow.dimensions.some(
      item => item.linkId === dimension.linkId
    );
    return isLatest
      ? previousRow.dimensions.find(item => item.linkId === dimension.linkId)
      : undefined;
  };

  return (
    <article
      id={`result-${questionnaireId}`}
      data-testid='report-result-card'
      data-questionnaire-id={questionnaireId}
      className='border-border bg-card scroll-mt-24 rounded-xl border p-4'
    >
      <div className='mb-3 flex flex-wrap items-center gap-2'>
        <h3 className='text-foreground text-card-title-sm'>{title}</h3>
        {trend.kind === 'baseline' && (
          <span
            data-testid='report-baseline-chip'
            className='bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs font-semibold'
          >
            {baselineCompareLabel
              ? t('report.baseline_compare', { batch: baselineCompareLabel })
              : t('report.baseline')}
          </span>
        )}
      </div>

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

      {dimensions.length > 1 ? (
        <div className='space-y-3'>
          {dimensions.map(dimension => (
            <DimensionRow
              key={dimension.linkId}
              dimension={dimension}
              scale={scaleByLinkId.get(dimension.linkId)}
              previous={previousDimensionOf(dimension)}
            />
          ))}
        </div>
      ) : (
        <div className='space-y-4'>
          {dimensions.map(dimension => (
            <DimensionBlock
              key={dimension.linkId}
              dimension={dimension}
              scale={scaleByLinkId.get(dimension.linkId)}
            />
          ))}
        </div>
      )}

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

      {trend.kind === 'trend' && (
        <div className='border-border mt-4 border-t pt-3'>
          <button
            type='button'
            data-testid='report-history-toggle'
            aria-expanded={historyOpen}
            onClick={() => setHistoryOpen(value => !value)}
            className='text-charcoal-700 text-xs font-semibold underline'
          >
            {historyOpen ? t('report.history_hide') : t('report.history_show')}
          </button>
          {historyOpen && (
            <div data-testid='report-history' className='mt-2'>
              <DimensionHistory rows={rows} />
            </div>
          )}
        </div>
      )}
    </article>
  );
}
