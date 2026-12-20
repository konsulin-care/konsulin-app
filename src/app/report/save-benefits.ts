import type { ResearchBatch } from '@/utils/fhir/research';

/** Translator shape accepted by {@link guestSaveBenefits} (from `useTranslations`). */
export type SaveBenefitsTranslate = (
  key: string,
  values?: Record<string, string | number>
) => string;

/**
 * Benefit lines explaining why a guest should save the report.
 *
 * The findings benefit always applies; the batch benefits only make sense
 * when another batch follows the completed one.
 *
 * @param t - Translator for the `common` message namespace.
 * @param nextBatch - The batch after the completed one, or null when none.
 * @returns The localised benefit lines, findings first.
 */
export function guestSaveBenefits(
  t: SaveBenefitsTranslate,
  nextBatch: ResearchBatch | null
): string[] {
  const findings = t('report.save_benefit_findings');
  if (nextBatch === null) return [findings];
  return [
    findings,
    t('report.save_benefit_compare'),
    t('report.save_benefit_reminder')
  ];
}
