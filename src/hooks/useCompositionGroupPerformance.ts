import { useMemo } from 'react';
import type { ChartInterval } from '../components/stockMarket.types';
import type { CompositionGroupKey, GroupValues } from '../services/compositionGroups';
import { periodPerformance, sliceSeriesForInterval } from '../services/performanceSeries';
import { usePortfolioPerformance } from './usePortfolioPerformance';
import { usePortfolioIntradayPerformance } from './usePortfolioIntradayPerformance';

export type GroupPeriodPerformance = { gain: number; gainPercent: number };

const GROUP_KEYS: CompositionGroupKey[] = ['stock', 'etf', 'crypto', 'bvb'];
const EMPTY = { value: 0, costBasis: 0 };

function performanceByGroup(
  start: GroupValues | undefined,
  end: GroupValues | undefined,
): Map<CompositionGroupKey, GroupPeriodPerformance> {
  const result = new Map<CompositionGroupKey, GroupPeriodPerformance>();
  for (const key of GROUP_KEYS) {
    const { gain, gainPercent } = periodPerformance(start?.[key] ?? EMPTY, end?.[key] ?? EMPTY);
    result.set(key, { gain, gainPercent });
  }
  return result;
}

/**
 * Per-group P&L over the chart's selected range, using the same series and
 * maths as the performance card header, so the groups add up to its $ gain.
 */
export function useCompositionGroupPerformance(
  portfolioId: string,
  interval: ChartInterval,
  enabled: boolean,
) {
  const isIntraday = interval === '1D';
  // An empty id keeps the daily hook idle (its transactions query is disabled).
  const daily = usePortfolioPerformance('all', enabled ? portfolioId : '');
  const intraday = usePortfolioIntradayPerformance('all', portfolioId, enabled && isIntraday);

  const byGroup = useMemo(() => {
    if (!enabled) return null;
    const series = isIntraday ? intraday.data : sliceSeriesForInterval(daily.data, interval);
    if (series.length === 0) return null;
    return performanceByGroup(series[0].groups, series[series.length - 1].groups);
  }, [enabled, isIntraday, intraday.data, daily.data, interval]);

  return {
    byGroup,
    isLoading: enabled && (isIntraday ? intraday.isLoading : daily.isLoading),
  };
}
