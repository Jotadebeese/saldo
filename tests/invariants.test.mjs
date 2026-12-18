import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function walkFiles(dir, extensions, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === ".next" || entry === ".git") continue;
    const full = path.join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      walkFiles(full, extensions, acc);
    } else if (extensions.some((ext) => full.endsWith(ext))) {
      acc.push(full);
    }
  }
  return acc;
}

function rel(p) {
  return path.relative(ROOT, p).replaceAll("\\", "/");
}

test("Invariant 1: Contracts and golden vectors enforce integer minor units and fx_rate_e9", () => {
  const openapiPath = path.join(ROOT, "spec/openapi.yaml");
  const vectorsPath = path.join(ROOT, "spec/golden-vectors.json");

  assert.ok(existsSync(openapiPath), "spec/openapi.yaml must exist");
  assert.ok(existsSync(vectorsPath), "spec/golden-vectors.json must exist");

  const openapi = readFileSync(openapiPath, "utf8");
  assert.equal(/\bformat:\s*(float|double)\b/.test(openapi), false, "openapi.yaml must not declare float/double formats");
  assert.equal(/\bfx_rate_e6\b|\brate_e6\b/.test(openapi), false, "openapi.yaml must use fx_rate_e9, not legacy e6");

  const vectors = JSON.parse(readFileSync(vectorsPath, "utf8"));
  const totalVectors =
    vectors.floor_div_vectors.length +
    vectors.fx_conversion_vectors.length +
    vectors.date_clamping_vectors.length +
    vectors.cycle_bounds_vectors.length +
    vectors.occurrence_expansion_vectors.length +
    vectors.deterministic_id_vectors.length +
    vectors.safe_to_spend_vectors.length;
  assert.ok(totalVectors >= 15, `expected >= 15 golden vectors, found ${totalVectors}`);

  function assertIntegerMoneyTree(node, trail) {
    if (Array.isArray(node)) {
      node.forEach((item, idx) => assertIntegerMoneyTree(item, `${trail}[${idx}]`));
      return;
    }
    if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node)) {
        assert.notEqual(k, "fx_rate_e6", `legacy fx_rate_e6 found at ${trail}.${k}`);
        if ((k.endsWith("_minor") || k.endsWith("_e9")) && v !== null) {
          assert.equal(
            Number.isSafeInteger(v),
            true,
            `money/FX field ${trail}.${k} must be a safe integer, got ${v}`,
          );
        }
        assertIntegerMoneyTree(v, `${trail}.${k}`);
      }
    }
  }
  assertIntegerMoneyTree(vectors, "golden-vectors");
});

test("Invariant 2: TS and Go ledger engines contain zero floating-point money operations", () => {
  const tsMoneyFiles = [
    path.join(ROOT, "apps/web/src/lib/ledger-engine/engine.ts"),
    path.join(ROOT, "apps/web/src/lib/ledger-engine/currency.ts"),
    path.join(ROOT, "apps/web/src/lib/ledger-engine/math.ts"),
  ];
  const bannedTsFloat = /\b(parseFloat|Math\.round|Math\.floor|Math\.ceil|toFixed)\b/;

  for (const file of tsMoneyFiles) {
    const src = readFileSync(file, "utf8");
    const match = bannedTsFloat.exec(src);
    assert.equal(match, null, `${rel(file)} uses banned float op: ${match?.[0]}`);
  }

  const goLedgerFiles = walkFiles(path.join(ROOT, "backend/internal/ledger"), [".go"]);
  assert.ok(goLedgerFiles.length > 0, "Go ledger package must exist");
  for (const file of goLedgerFiles) {
    const src = readFileSync(file, "utf8");
    const match = /\bfloat(32|64)\b/.exec(src);
    assert.equal(match, null, `${rel(file)} must not use ${match?.[0]}`);
  }
});

test("Invariant 3: SQL query files scope every user-owned query explicitly by user_id", () => {
  const sqlDir = path.join(ROOT, "backend/internal/db/queries");
  const sqlFiles = walkFiles(sqlDir, [".sql"]);

  for (const file of sqlFiles) {
    const src = readFileSync(file, "utf8");
    const blocks = src.split(/(?=^--\s*name:)/m).filter((b) => b.trim().startsWith("-- name:"));
    for (const block of blocks) {
      const header = block.split(/\r?\n/, 1)[0] ?? "";
      if (block.includes("-- @global-query")) continue;
      assert.ok(
        /\buser_id\b/.test(block),
        `${rel(file)} query (${header}) must explicitly scope by user_id or declare -- @global-query`,
      );
    }
  }
});

test("Invariant 4: Bevel Midnight Sanctuary design tokens and anti-slop discipline in apps/web", () => {
  const globalsPath = path.join(ROOT, "apps/web/src/app/globals.css");
  const globals = readFileSync(globalsPath, "utf8");

  const requiredTokens = [
    "--bg-canvas",
    "--bg-surface",
    "--bg-elevated",
    "--bg-inset",
    "--bg-obsidian",
    "--ink-primary",
    "--ink-secondary",
    "--ink-muted",
    "--accent-blue",
    "--accent-red",
    "--accent-mint",
    "--accent-gold",
    "--border-hairline",
    "--border-strong",
    "@theme inline",
    "--color-canvas",
    "--color-surface",
    "--color-ai",
    "--color-shu",
    "--color-mint",
    "--color-gold",
    "--radius-chassis",
  ];
  for (const token of requiredTokens) {
    assert.ok(globals.includes(token), `globals.css missing required token/block: ${token}`);
  }

  // Ban generic SaaS neon/slate/purple classes and ad-hoc gradients in TSX components
  const uiTsxFiles = walkFiles(path.join(ROOT, "apps/web/src"), [".tsx"]);
  const bannedGenericSlop =
    /\b(bg-slate-|bg-indigo-|bg-purple-|bg-violet-|bg-cyan-|bg-fuchsia-|from-purple-|from-indigo-|from-blue-|bg-gradient-|bg-linear-|bg-radial-|shadow-2xl)\b/;
  const hexColorRe = /#[0-9a-fA-F]{3,8}\b/;

  for (const file of uiTsxFiles) {
    const src = readFileSync(file, "utf8");
    const slopMatch = bannedGenericSlop.exec(src);
    assert.equal(slopMatch, null, `${rel(file)} uses banned generic SaaS utility: ${slopMatch?.[0]}`);

    const lines = src.split(/\r?\n/);
    lines.forEach((line, idx) => {
      // Allow HTML viewport themeColor meta tag in root layout.tsx (CSS vars unsupported there).
      if (file.endsWith("layout.tsx") && line.includes("themeColor")) return;
      const match = hexColorRe.exec(line);
      assert.equal(
        match,
        null,
        `${rel(file)}:${idx + 1} uses hardcoded hex color ${match?.[0]} instead of semantic tokens`,
      );
    });
  }
});
