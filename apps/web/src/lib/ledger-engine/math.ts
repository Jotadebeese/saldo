const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);
const MIN_SAFE = BigInt(Number.MIN_SAFE_INTEGER);

export function assertSafeInt(value: number, label: string): number {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} must be a safe integer, got ${value}`);
  }
  return value;
}

export function bigIntToSafeInt(value: bigint, label: string): number {
  if (value > MAX_SAFE || value < MIN_SAFE) {
    throw new RangeError(`${label} overflows JS safe integer: ${value.toString()}`);
  }
  return Number(value);
}

/**
 * Exact mathematical floor division for b > 0, matching Go's ledger.FloorDiv.
 * Unlike BigInt `/` (truncates toward zero), floorDiv(-5, 2) === -3.
 */
export function floorDivBigInt(a: bigint, b: bigint): bigint {
  if (b <= 0n) {
    throw new RangeError(`floorDiv divisor must be positive, got ${b.toString()}`);
  }
  let q = a / b;
  const r = a % b;
  if (r !== 0n && a < 0n) {
    q -= 1n;
  }
  return q;
}

export function floorDiv(a: number, b: number): number {
  assertSafeInt(a, "floorDiv numerator");
  assertSafeInt(b, "floorDiv denominator");
  return bigIntToSafeInt(floorDivBigInt(BigInt(a), BigInt(b)), "floorDiv result");
}

/**
 * Exact half-to-even (banker's) division for positive denominator.
 */
export function roundHalfEvenBigInt(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) {
    throw new RangeError(`denominator must be positive, got ${denominator.toString()}`);
  }
  const negative = numerator < 0n;
  const absNum = negative ? -numerator : numerator;
  let quotient = absNum / denominator;
  const remainder = absNum % denominator;
  const twiceRem = remainder * 2n;

  if (twiceRem > denominator || (twiceRem === denominator && (quotient & 1n) === 1n)) {
    quotient += 1n;
  }
  return negative ? -quotient : quotient;
}
