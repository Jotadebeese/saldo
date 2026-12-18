import type { CivilDate } from "./types";

export const SALDO_NAMESPACE_UUID = "6f1a3b2e-9c4d-5e8f-a1b2-3c4d5e6f7a8b";

function parseUuidHex(uuid: string): Uint8Array {
  const clean = uuid.replace(/-/g, "");
  if (!/^[0-9a-fA-F]{32}$/.test(clean)) {
    throw new RangeError(`Invalid UUID: ${uuid}`);
  }
  const bytes = new Uint8Array(16);
  for (let i = 0; i < 16; i += 1) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function formatUuidBytes(bytes: Uint8Array): string {
  const hex: string[] = [];
  for (let i = 0; i < 16; i += 1) {
    hex.push((bytes[i] ?? 0).toString(16).padStart(2, "0"));
  }
  const s = hex.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`;
}

/**
 * Pure synchronous SHA-1 (RFC 3174) strictly for deterministic RFC 4122 UUIDv5
 * generation so browser, Web Worker, and Node share identical sync code without
 * external crypto packages.
 */
function sha1(message: Uint8Array): Uint8Array {
  const msgLen = message.length;
  const bitLen = BigInt(msgLen) * 8n;
  const paddedLen = Math.ceil((msgLen + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(message);
  padded[msgLen] = 0x80;

  const view = new DataView(padded.buffer);
  view.setBigUint64(paddedLen - 8, bitLen, false);

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;

  const w = new Uint32Array(80);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 80; i += 1) {
      const x = (w[i - 3]! ^ w[i - 8]! ^ w[i - 14]! ^ w[i - 16]!) >>> 0;
      w[i] = ((x << 1) | (x >>> 31)) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;

    for (let i = 0; i < 80; i += 1) {
      let f: number;
      let k: number;
      if (i < 20) {
        f = ((b & c) | (~b & d)) >>> 0;
        k = 0x5a827999;
      } else if (i < 40) {
        f = (b ^ c ^ d) >>> 0;
        k = 0x6ed9eba1;
      } else if (i < 60) {
        f = ((b & c) | (b & d) | (c & d)) >>> 0;
        k = 0x8f1bbcdc;
      } else {
        f = (b ^ c ^ d) >>> 0;
        k = 0xca62c1d6;
      }
      const rotA = ((a << 5) | (a >>> 27)) >>> 0;
      const temp = (rotA + f + e + k + w[i]!) >>> 0;
      e = d;
      d = c;
      c = ((b << 30) | (b >>> 2)) >>> 0;
      b = a;
      a = temp;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
  }

  const out = new Uint8Array(20);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  return out;
}

export function uuidv5(namespaceUuid: string, name: string): string {
  const nsBytes = parseUuidHex(namespaceUuid);
  const nameBytes = new TextEncoder().encode(name);
  const payload = new Uint8Array(nsBytes.length + nameBytes.length);
  payload.set(nsBytes, 0);
  payload.set(nameBytes, nsBytes.length);

  const digest = sha1(payload).slice(0, 16);
  digest[6] = ((digest[6] ?? 0) & 0x0f) | 0x50; // Version 5
  digest[8] = ((digest[8] ?? 0) & 0x3f) | 0x80; // RFC 4122 variant
  return formatUuidBytes(digest);
}

export function deterministicCycleId(
  userScope: string,
  startDate: CivilDate,
  endDate: CivilDate,
): string {
  return uuidv5(SALDO_NAMESPACE_UUID, `cycle:${userScope}:${startDate}:${endDate}`);
}

export function deterministicBillInstanceId(
  cycleId: string,
  recurringBillId: string,
  occurrenceIndex: number,
  isSinkingAllocation: boolean,
): string {
  const kind = isSinkingAllocation ? "sinking" : "due";
  return uuidv5(
    SALDO_NAMESPACE_UUID,
    `bill:${cycleId}:${recurringBillId}:${occurrenceIndex}:${kind}`,
  );
}

export function deterministicIncomeInstanceId(
  cycleId: string,
  incomeSourceId: string,
  occurrenceIndex: number,
): string {
  return uuidv5(
    SALDO_NAMESPACE_UUID,
    `income:${cycleId}:${incomeSourceId}:${occurrenceIndex}`,
  );
}
