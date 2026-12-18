export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[960px] flex-col justify-center px-4 py-12">
      <section className="rounded-chassis border-2 border-frame bg-surface">
        <header className="flex items-center justify-between border-b border-hairline px-5 py-3 font-mono text-[10px] font-medium tracking-[0.08em] text-ink-muted uppercase">
          <span>SALDO · PHASE 0 ENGINE</span>
          <span className="inline-flex items-center gap-2">
            <span
              className="inline-block h-2 w-2 rounded-full bg-ai"
              aria-hidden="true"
            />
            <span>SPEC LOCKED</span>
          </span>
        </header>
        <div className="space-y-4 px-5 py-8">
          <p className="font-mono text-[10px] font-medium tracking-[0.08em] text-ink-muted uppercase">
            SAFE-TO-SPEND INSTRUMENT
          </p>
          <h1 className="font-mono text-4xl font-light tracking-[-0.04em] text-ai tabular-readout">
            0.00
          </h1>
          <p className="max-w-lg text-[15px] leading-relaxed text-ink-secondary">
            Deterministic integer-cent ledger engine and cross-language golden
            vectors initialized. Phase 1 local-first PWA interface coming next.
          </p>
        </div>
      </section>
    </main>
  );
}
