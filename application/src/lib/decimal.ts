import Decimal from 'decimal.js';

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export function dec(value: Decimal.Value | null | undefined): Decimal {
  if (value === null || value === undefined || value === '') {
    return new Decimal(0);
  }
  return new Decimal(value);
}

export function money4(value: Decimal.Value | null | undefined): string {
  return dec(value).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

export function rate8(value: Decimal.Value | null | undefined): string {
  return dec(value).toDecimalPlaces(8, Decimal.ROUND_HALF_UP).toFixed(8);
}

export function idrInt(value: Decimal.Value | null | undefined): string {
  return dec(value).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toFixed(0);
}

export function formatMoneyDisplay(value: Decimal.Value | null | undefined, decimals = 2): string {
  const num = Number(dec(value).toDecimalPlaces(decimals).toFixed(decimals));
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

export { Decimal };
