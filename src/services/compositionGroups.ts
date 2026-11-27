import type { CompositionFilter } from '../components/FilterControl';
import { Currency, TransactionType } from '../types/positions';

/** The buckets the 'All' composition rolls positions up into. */
export type CompositionGroupKey = Exclude<CompositionFilter, 'all'>;

/** Value and remaining cost of one group on one day / tick (USD). */
export type GroupValue = { value: number; costBasis: number };

export type GroupValues = Partial<Record<CompositionGroupKey, GroupValue>>;

/** Same split as the Stocks / ETF / Crypto / BVB filters (RON always goes to BVB). */
export function groupKeyFor(
  transactionType: TransactionType,
  currency: Currency | string | undefined,
): CompositionGroupKey {
  if (transactionType === TransactionType.Crypto) return 'crypto';
  if (currency === Currency.RON) return 'bvb';
  if (transactionType === TransactionType.Etf) return 'etf';
  return 'stock';
}

/** Adds `value` / `costBasis` into `groups[key]`, creating the bucket on first use. */
export function addToGroup(
  groups: GroupValues,
  key: CompositionGroupKey,
  value: number,
  costBasis: number,
): void {
  const bucket = groups[key] ?? { value: 0, costBasis: 0 };
  bucket.value += value;
  bucket.costBasis += costBasis;
  groups[key] = bucket;
}
