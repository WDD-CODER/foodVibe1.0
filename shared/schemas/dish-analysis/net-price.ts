import type { DealerType } from '../entities/business.schema'

/** Plan 724: a dish's selling price without VAT. One shared rule for the menu page, the month close and the analysis. */
export function netPriceOf(priceWithVat: number, vatRatePct: number, dealerType: DealerType): number {
  if (dealerType === 'patur') return priceWithVat
  return Math.round((priceWithVat / (1 + vatRatePct / 100)) * 100) / 100
}

/** Plan 844: an invoice price without VAT. Not rounded to 2 decimals (a price per gram needs more); 6 decimals. An exempt dealer (`patur`) keeps the gross price. */
export function netCostOfVat(price: number, vatRatePct: number, dealerType: DealerType): number {
  if (dealerType === 'patur') return price
  return Math.round((price / (1 + vatRatePct / 100)) * 1000000) / 1000000
}
