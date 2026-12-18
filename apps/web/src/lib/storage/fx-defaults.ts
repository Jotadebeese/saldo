import {
  currencyMinorExponent,
  formatMinorUnits,
  roundHalfEvenBigInt,
  type CurrencyCode,
  type MinorUnits,
} from "@/lib/ledger-engine";

export const FX_SCALE_E9 = 1_000_000_000;

export const SUPPORTED_CURRENCIES: readonly CurrencyCode[] = [
  "THB",
  "AUD",
  "USD",
  "COP",
  "EUR",
  "GBP",
  "JPY",
  "SGD",
  "VND",
  "CAD",
] as const;

export const CURRENCY_SYMBOL: Readonly<Record<string, string>> = {
  THB: "฿",
  AUD: "A$",
  USD: "$",
  COP: "COP ",
  EUR: "€",
  GBP: "£",
  JPY: "¥",
  SGD: "S$",
  VND: "₫",
  CAD: "C$",
  KWD: "KD ",
};

/**
 * Reference cached Phase 1 USD cross-rates (1 USD = X currency, scaled by 1e9).
 * Phase 2 replaces these with live daily Frankfurter v2 snapshots from Go.
 */
const PER_USD_E9: Readonly<Record<string, bigint>> = {
  USD: 1_000_000_000n,
  THB: 34_200_000_000n,
  AUD: 1_530_000_000n,
  COP: 4_200_000_000_000n,
  EUR: 920_000_000n,
  GBP: 790_000_000n,
  JPY: 152_000_000_000n,
  SGD: 1_340_000_000n,
  VND: 25_400_000_000_000n,
  CAD: 1_390_000_000n,
};

/**
 * Computes default rate_e9 for converting 1 unit of fromCurrency into toCurrency.
 */
export function getDefaultRateE9(fromCurrency: CurrencyCode, toCurrency: CurrencyCode): number {
  const from = fromCurrency.toUpperCase();
  const to = toCurrency.toUpperCase();
  if (from === to) return FX_SCALE_E9;

  const fromPerUsd = PER_USD_E9[from] ?? 1_000_000_000n;
  const toPerUsd = PER_USD_E9[to] ?? 1_000_000_000n;
  // 1 fromCurrency = (toPerUsd / fromPerUsd) toCurrency, scaled by 1e9
  const rate = roundHalfEvenBigInt(toPerUsd * 1_000_000_000n, fromPerUsd);
  return Math.max(1, Number(rate));
}

export function buildDefaultFxTable(baseCurrency: CurrencyCode): Record<string, number> {
  const base = baseCurrency.toUpperCase();
  const table: Record<string, number> = {};
  for (const code of SUPPORTED_CURRENCIES) {
    table[code] = getDefaultRateE9(code, base);
  }
  return table;
}

export function resolveRateE9(
  fromCurrency: CurrencyCode,
  baseCurrency: CurrencyCode,
  overrides: Readonly<Record<string, number>>,
): number {
  const from = fromCurrency.toUpperCase();
  const base = baseCurrency.toUpperCase();
  if (from === base) return FX_SCALE_E9;
  const custom = overrides[from];
  if (custom && Number.isSafeInteger(custom) && custom > 0) {
    return custom;
  }
  return getDefaultRateE9(from, base);
}

/**
 * Formats an integer rate_e9 (rate * 1e9) for crisp display (zero float precision bugs).
 */
export function formatRateE9(rateE9: number, decimals = 4): string {
  const scale = 1_000_000_000n;
  const big = BigInt(rateE9);
  const whole = big / scale;
  const fracFull = (big % scale).toString().padStart(9, "0");
  if (whole === 0n) {
    return `0.${fracFull.slice(0, 6)}`;
  }
  return `${whole.toString()}.${fracFull.slice(0, decimals)}`;
}

/**
 * Parses a human decimal string (e.g. "22.35") into exact integer fx_rate_e9
 * using pure string digit slicing (zero floats).
 */
export function parseRateStringToE9(raw: string): number | null {
  const cleaned = raw.trim().replaceAll(",", "");
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const [wholePart = "0", fracPart = ""] = cleaned.split(".");
  const paddedFrac = fracPart.slice(0, 9).padEnd(9, "0");
  const combined = BigInt(wholePart) * 1_000_000_000n + BigInt(paddedFrac);
  if (combined <= 0n || combined > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(combined);
}

/**
 * Parses a decimal monetary string (e.g. "1250.50") into integer minor units
 * for the given ISO 4217 currency using pure string/BigInt parsing (zero floats).
 */
export function parseDecimalToMinor(raw: string, currency: CurrencyCode): MinorUnits | null {
  const cleaned = raw.trim().replaceAll(",", "");
  if (!cleaned || !/^\d+(\.\d*)?$/.test(cleaned)) return null;
  const exp = currencyMinorExponent(currency);
  const [wholePart = "0", fracPart = ""] = cleaned.split(".");
  const wholeBig = BigInt(wholePart || "0");
  if (exp === 0) {
    const val = wholeBig;
    if (val > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    return Number(val);
  }
  const fracDigits = fracPart.slice(0, exp).padEnd(exp, "0");
  const val = wholeBig * 10n ** BigInt(exp) + BigInt(fracDigits);
  if (val > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(val);
}

/**
 * Formats integer minor units with currency prefix symbol (e.g. "฿4,250.00" or "−฿420.00").
 */
export function formatMoneyDisplay(
  amountMinor: MinorUnits,
  currency: CurrencyCode,
  options: { showPositiveSign?: boolean; hideZeroDecimals?: boolean } = {},
): string {
  const code = currency.toUpperCase();
  const symbol = CURRENCY_SYMBOL[code] ?? `${code} `;
  const formatted = formatMinorUnits(amountMinor, code, {
    showPositiveSign: options.showPositiveSign,
  });

  let display = formatted;
  if (options.hideZeroDecimals) {
    const exp = currencyMinorExponent(code);
    if (exp > 0) {
      const zeroSuffix = `.${"0".repeat(exp)}`;
      if (display.endsWith(zeroSuffix)) {
        display = display.slice(0, -zeroSuffix.length);
      }
    }
  }

  if (display.startsWith("\u2212") || display.startsWith("+")) {
    return `${display[0]}${symbol}${display.slice(1)}`;
  }
  return `${symbol}${display}`;
}
