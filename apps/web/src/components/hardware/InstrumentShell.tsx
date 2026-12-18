"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { QuickAddDrawer } from "@/components/domain/QuickAddDrawer";
import { FlameGlyph, MoonGlyph, SunGlyph } from "@/components/icons/SaldoGlyphs";
import { useLedger } from "@/components/providers/LedgerProvider";
import { SanctuaryDrawer } from "@/components/sanctuary/SanctuaryDrawer";
import { useToyGame } from "@/lib/toy/gameState";
import { playSwitchSnap } from "@/lib/toy/soundEngine";
import { HardwareButton, LedPip } from "./HardwarePrimitives";
import {
  ActivityIcon,
  CloseIcon,
  HomeIcon,
  PlanIcon,
  PlusIcon,
  SettingsIcon,
  VaultIcon,
  VolumeOffIcon,
  VolumeOnIcon,
} from "./Icons";

const NAV_ITEMS = [
  { href: "/", label: "Today", Icon: HomeIcon },
  { href: "/bills", label: "Bills", Icon: VaultIcon },
  { href: "/ledger", label: "Activity", Icon: ActivityIcon },
  { href: "/cycle", label: "Plan", Icon: PlanIcon },
] as const;

export function InstrumentShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { ready, error, mode, isOnline, state, openQuickAdd, exitDemoMode } = useLedger();
  const {
    theme,
    toggleTheme,
    sfxOn,
    toggleSfx,
    streakCount,
    openSanctuary,
    toast,
    dismissToast,
  } = useToyGame();

  const isSetupRoute = pathname === "/setup";
  const isHomeRoute = pathname === "/";

  return (
    <div className="bevel-bg min-h-dvh pb-[calc(6.75rem+env(safe-area-inset-bottom))] sm:pb-16">
      {/* Floating Frosted Glass Header */}
      <header className="sticky top-0 z-30 px-3 pt-2.5 sm:px-6 sm:pt-4">
        <div className="bevel-dock mx-auto flex max-w-[920px] items-center justify-between gap-2 rounded-full px-3 py-1.5 sm:px-4">
          <div className="flex items-center gap-5">
            <Link
              href="/"
              onClick={() => playSwitchSnap()}
              className="inline-flex min-h-9 items-center gap-2 pl-1 text-[15px] font-bold tracking-[-0.03em] text-ink"
            >
              <span className="relative inline-flex h-7 w-7 items-center justify-center rounded-full bg-mint-soft ring-1 ring-mint/35">
                <span className="h-3 w-3 rounded-full border-2 border-mint" />
              </span>
              <span>Saldo</span>
            </Link>

            {!isSetupRoute && (
              <nav aria-label="Primary navigation" className="hidden items-center gap-1 sm:flex">
                {NAV_ITEMS.map(({ href, label }) => {
                  const active = pathname === href;
                  return (
                    <Link
                      key={href}
                      href={href}
                      onClick={() => playSwitchSnap()}
                      aria-current={active ? "page" : undefined}
                      className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                        active
                          ? "bg-obsidian text-ink-inverse"
                          : "text-ink-secondary hover:bg-inset hover:text-ink"
                      }`}
                    >
                      {label}
                    </Link>
                  );
                })}
              </nav>
            )}
          </div>

          <div className="flex items-center gap-1">
            {state?.settings.onboarded && streakCount > 0 && (
              <button
                type="button"
                onClick={openSanctuary}
                className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full bg-gold-soft px-2.5 text-xs font-bold text-gold tabular-readout transition-opacity hover:opacity-90"
                title="Open Salo's Sanctuary & streaks"
              >
                <FlameGlyph className="h-3.5 w-3.5" />
                <span>{streakCount}</span>
              </button>
            )}

            {mode === "demo" && (
              <button
                type="button"
                onClick={() => void exitDemoMode()}
                className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full bg-ai-soft px-2.5 text-xs font-semibold text-ai transition-colors hover:bg-ai hover:text-ink-inverse"
                title="Exit demo mode"
              >
                <span>Demo</span>
                <span aria-hidden="true">×</span>
              </button>
            )}

            {!isOnline && (
              <span className="inline-flex items-center gap-1 rounded-full bg-inset px-2 py-1 text-[11px] font-medium text-ink-secondary">
                <LedPip tone="hollow" />
                <span>Offline</span>
              </span>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to daylight mode" : "Switch to midnight mode"}
              title={theme === "dark" ? "Daylight mode" : "Midnight mode"}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-inset hover:text-ink"
            >
              {theme === "dark" ? <SunGlyph className="h-4 w-4" /> : <MoonGlyph className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={toggleSfx}
              aria-pressed={sfxOn}
              aria-label={sfxOn ? "Mute sounds" : "Enable sounds"}
              title={sfxOn ? "Mute sounds" : "Enable sounds"}
              className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-inset hover:text-ink sm:inline-flex"
            >
              {sfxOn ? <VolumeOnIcon className="h-4 w-4" /> : <VolumeOffIcon className="h-4 w-4 opacity-55" />}
            </button>

            {!isSetupRoute && state?.settings.onboarded && (
              <div className="hidden pl-0.5 sm:block">
                <HardwareButton
                  variant="mint"
                  size="sm"
                  onClick={() => openQuickAdd()}
                  title="Add expense or income (shortcut: N)"
                >
                  <PlusIcon className="h-3.5 w-3.5" />
                  <span>Add</span>
                </HardwareButton>
              </div>
            )}

            <Link
              href="/settings"
              onClick={() => playSwitchSnap()}
              aria-label="Settings"
              aria-current={pathname === "/settings" ? "page" : undefined}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                pathname === "/settings"
                  ? "bg-obsidian text-ink-inverse"
                  : "text-ink-secondary hover:bg-inset hover:text-ink"
              }`}
            >
              <SettingsIcon className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content (Home bleeds edge-to-edge on mobile for immersive Sanctuary stage!) */}
      <main
        className={`mx-auto max-w-[920px] ${
          isHomeRoute ? "px-0 pt-2 sm:px-6 sm:pt-5" : "px-3.5 pt-4 sm:px-6 sm:pt-6"
        }`}
      >
        {toast && (
          <div className={isHomeRoute ? "px-3.5 pb-3 sm:px-0" : "pb-4"}>
            <div
              key={toast.id}
              role="status"
              className="animate-bevel-in bevel-card flex items-center justify-between gap-3 px-4 py-3"
            >
              <div className="flex items-center gap-3">
                <LedPip
                  size="md"
                  tone={
                    toast.tone === "mint"
                      ? "mint"
                      : toast.tone === "gold"
                        ? "gold"
                        : toast.tone === "shu"
                          ? "shu"
                          : "ai"
                  }
                />
                <div>
                  <div className="text-sm font-semibold text-ink">{toast.headline}</div>
                  <div className="text-xs text-ink-secondary">{toast.subline}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={dismissToast}
                aria-label="Dismiss notification"
                className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-muted hover:bg-inset hover:text-ink"
              >
                <CloseIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className={isHomeRoute ? "px-3.5 pb-3 sm:px-0" : "pb-4"}>
            <div
              role="alert"
              className="rounded-panel bg-shu-soft px-4 py-3 text-sm font-medium text-shu"
            >
              {error}
            </div>
          </div>
        )}

        {!ready ? (
          <div className="flex min-h-[55dvh] flex-col items-center justify-center gap-3">
            <LedPip tone="mint" size="md" />
            <p className="text-xs font-medium text-ink-muted">Opening Salo&apos;s Sanctuary…</p>
          </div>
        ) : (
          children
        )}
      </main>

      {/* Floating Frosted Glass Bottom Mobile Dock */}
      {!isSetupRoute && state?.settings.onboarded && (
        <nav
          aria-label="Bottom navigation"
          className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:hidden"
        >
          <div className="bevel-dock pointer-events-auto mx-auto grid max-w-[390px] grid-cols-5 items-center gap-1 rounded-full px-2 py-1.5">
            {NAV_ITEMS.slice(0, 2).map(({ href, label, Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => playSwitchSnap()}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-full transition-colors ${
                    active ? "bg-inset text-ink font-semibold" : "text-ink-muted"
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" />
                  <span className="text-[10px] leading-none">{label}</span>
                </Link>
              );
            })}

            {/* Center Luminous Jade + Action Pill */}
            <div className="flex items-center justify-center">
              <button
                type="button"
                onClick={() => {
                  playSwitchSnap();
                  openQuickAdd();
                }}
                aria-label="Add expense or income"
                className="bevel-btn bevel-btn-mint flex h-12 w-12 cursor-pointer items-center justify-center"
              >
                <PlusIcon className="h-5 w-5" />
              </button>
            </div>

            {NAV_ITEMS.slice(2).map(({ href, label, Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => playSwitchSnap()}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-full transition-colors ${
                    active ? "bg-inset text-ink font-semibold" : "text-ink-muted"
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" />
                  <span className="text-[10px] leading-none">{label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      <QuickAddDrawer />
      <SanctuaryDrawer />
    </div>
  );
}
