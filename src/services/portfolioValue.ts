import type { Currency } from '../types/positions';
import type {
  DailyCostBasis,
  DailyHoldings,
  DailyTickerCost,
  PortfolioDataPoint,
  PriceMatrix,
} from '../types/performance';
import {
  fxRateFor,
  fxRatesOnDate,
  sumCostBasis,
  type ForeignCurrency,
  type FxRates,
  type FxSeriesByCurrency,
} from './fx';
import { addToGroup, type CompositionGroupKey, type GroupValues } from './compositionGroups';

export type PortfolioValueOptions = {
  /** ticker → listing currency */
  tickerCurrency?: Map<string, Currency>;
  /**
   * Daily currency→USD FX (e.g. from RONUSD=X / EURUSD=X history).
   * Preferred over the scalar `fxRates` when converting non-USD holdings.
   */
  fxByDate?: FxSeriesByCurrency;
  /** Fallback currency→USD FX when a date is missing from `fxByDate`. */
  fxRates?: FxRates;
  /** Currencies whose market value and cost basis are converted to USD. */
  convertCurrencies?: readonly ForeignCurrency[];
  /**
   * Per-day per-ticker remaining cost (native currency).
   * Used to value holdings at cost when a market quote is missing.
   */
  dailyTickerCost?: DailyTickerCost;
  /** ticker → composition group; when set, each point also carries `groups`. */
  tickerGroup?: Map<string, CompositionGroupKey>;
};

/**
 * Combines a daily holdings snapshot with a pre-built price matrix to
 * produce the total portfolio value and cost basis for every calendar day.
 *
 * For each day the value is: Σ (shares_held[ticker] × price[ticker][date] × fx)
 * When market price is missing, falls back to that ticker's remaining cost basis
 * so unpriced lots do not sit at $0 and later inflate TTWROR.
 *
 * The output array preserves the insertion order of `dailyHoldings`, which
 * is ascending date order as produced by the FIFO engine.
 */
export function computePortfolioValue(
  dailyHoldings: DailyHoldings,
  priceMatrix: PriceMatrix,
  dailyCostBasis: DailyCostBasis,
  options: PortfolioValueOptions = {},
): PortfolioDataPoint[] {
  const {
    tickerCurrency,
    fxByDate,
    fxRates = new Map(),
    convertCurrencies = [],
    dailyTickerCost,
    tickerGroup,
  } = options;
  const result: PortfolioDataPoint[] = [];

  for (const [date, holdings] of dailyHoldings) {
    let totalValue = 0;
    const costs = dailyTickerCost?.get(date);
    const dayFx = fxRatesOnDate(fxByDate, date, fxRates, convertCurrencies);
    const groups: GroupValues | undefined = tickerGroup ? {} : undefined;

    for (const [ticker, shares] of holdings) {
      const currency = tickerCurrency?.get(ticker);
      const fx = fxRateFor(currency, dayFx, convertCurrencies);
      const marketPrice = priceMatrix.get(ticker)?.get(date);
      const cost = costs?.get(ticker);

      let tickerValue = 0;
      if (marketPrice !== undefined && marketPrice > 0) {
        tickerValue = shares * marketPrice * fx;
      } else if (cost !== undefined && cost > 0) {
        // No usable market quote — value at remaining lot cost (same FX treatment).
        tickerValue = cost * fx;
      }
      totalValue += tickerValue;

      const group = tickerGroup?.get(ticker);
      if (groups && group) addToGroup(groups, group, tickerValue, (cost ?? 0) * fx);
    }

    const costBasis = sumCostBasis(dailyCostBasis.get(date), dayFx, convertCurrencies);

    result.push({ date, value: totalValue, costBasis, groups });
  }

  return result;
}
