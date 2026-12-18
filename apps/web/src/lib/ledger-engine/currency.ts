import { assertSafeInt, bigIntToSafeInt, roundHalfEvenBigInt } from "./math";
import type { CurrencyCode, MinorUnits } from "./types";

const FX_SCALE_E9 = 1_000_000_000n;
const UNICODE_MINUS = "\u2212";

export const CURRENCY_MINOR_EXPONENT: Readonly<Record<string, number>> = {
  JPY: 0,
  KRW: 0,
  VND: 0,
  THB: 2,
  USD: 2,
  AUD: 2,
  EUR: 2,
  GBP: 2,
  COP: 2,
  CAD: 2,
  SGD: 2,
  MYR: 2,
  IDR: 2,
  PHP: 2,
  HKD: 2,
  NZD: 2,
  CHF: 2,
  MXN: 2,
  BRL: 2,
  KWD: 3,
  BHD: 3,
  OMR: 3,
};

export function currencyMinorExponent(code: CurrencyCode): number {
  const normalized = code.toUpperCase();
  const exp = CURRENCY_MINOR_EXPONENT[normalized];
  if (exp === undefined) {
    throw new RangeError(`Unsupported ISO 4217 currency: ${code}`);
  }
  return exp;
}

/**
 * Exact BigInt FX conversion using nano-unit rate (fx_rate_e9 = rate * 1e9)
 * and round-half-even rounding. Zero IEEE-754 floating-point math.
 */
export function convertToBaseMinor(
  amountMinor: MinorUnits,
  fromCurrency: CurrencyCode,
  toCurrency: CurrencyCode,
  fxRateE9: number,
): MinorUnits {
  assertSafeInt(amountMinor, "amountMinor");
  assertSafeInt(fxRateE9, "fxRateE9");
  if (fxRateE9 <= 0) {
    throw new RangeError(`fxRateE9 must be positive, got ${fxRateE9}`);
  }

  const fromExp = currencyMinorExponent(fromCurrency);
  const toExp = currencyMinorExponent(toCurrency);

  if (fromCurrency.toUpperCase() === toCurrency.toUpperCase() && fxRateE9 === 1_000_000_000) {
    return amountMinor;
  }

  const numerator = BigInt(amountMinor) * BigInt(fxRateE9) * 10n ** BigInt(toExp);
  const denominator = 10n ** BigInt(fromExp) * FX_SCALE_E9;
  const rounded = roundHalfEvenBigInt(numerator, denominator);
  return bigIntToSafeInt(rounded, "converted base minor units");
}

export interface FormatMinorOptions {
  showPositiveSign?: boolean;
  showCurrencyCode?: boolean;
}

/**
 * Formats integer minor units using pure BigInt division (zero floats) and
 * true Unicode minus U+2212 for negative values per DESIGN_SYSTEM.md.
 */
export function formatMinorUnits(
  amountMinor: MinorUnits,
  currency: CurrencyCode,
  options: FormatMinorOptions = {},
): string {
  assertSafeInt(amountMinor, "amountMinor");
  const exp = currencyMinorExponent(currency);
  const sign =
    amountMinor < 0
      ? UNICODE_MINUS
      : options.showPositiveSign && amountMinor > 0
        ? "+"
        : "";
  const abs = amountMinor < 0 ? -BigInt(amountMinor) : BigInt(amountMinor);

  let formatted: string;
  if (exp === 0) {
    formatted = groupThousands(abs.toString());
  } else {
    const scale = 10n ** BigInt(exp);
    const whole = abs / scale;
    const frac = (abs % scale).toString().padStart(exp, "0");
    formatted = `${groupThousands(whole.toString())}.${frac}`;
  }

  if (options.showCurrencyCode) {
    return `${sign}${formatted} ${currency.toUpperCase()}`;
  }
  return `${sign}${formatted}`;
}

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
