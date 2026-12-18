"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  GlassCard,
  HardwareButton,
  LedPip,
} from "@/components/hardware/HardwarePrimitives";
import { ChevronDownIcon } from "@/components/hardware/Icons";
import { useLedger } from "@/components/providers/LedgerProvider";
import { SUPPORTED_CURRENCIES } from "@/lib/storage/fx-defaults";

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function SettingsPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const {
    mode,
    isOnline,
    state,
    today,
    enterDemoMode,
    exitDemoMode,
    updateSettings,
    exportJSON,
    exportCSV,
    importJSON,
    wipePersonalData,
  } = useLedger();

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);

  if (!state) return null;
  const { settings } = state;

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importJSON(text);
      setStatusMessage("Backup restored.");
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Could not read backup file.");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {statusMessage && (
        <div className="bevel-card bg-mint-soft px-5 py-3 text-sm font-semibold text-mint">
          {statusMessage}
        </div>
      )}

      {/* Preferences */}
      <GlassCard className="p-5 sm:p-6">
        <h1 className="text-xl font-extrabold tracking-[-0.03em] text-ink sm:text-2xl">Settings</h1>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
              Main currency
            </label>
            <select
              value={settings.base_currency}
              onChange={(e) => void updateSettings({ base_currency: e.target.value })}
              className="bevel-input min-h-10 w-full px-3 text-sm font-semibold"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
              Cycle start day
            </label>
            <input
              type="number"
              min={1}
              max={31}
              value={settings.cycle_anchor_day}
              onChange={(e) => {
                const v = Number.parseInt(e.target.value, 10);
                if (v >= 1 && v <= 31) void updateSettings({ cycle_anchor_day: v });
              }}
              className="bevel-input min-h-10 w-full px-3 text-sm font-semibold tabular-readout"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
              Week starts on
            </label>
            <select
              value={settings.week_start_day}
              onChange={(e) =>
                void updateSettings({ week_start_day: Number.parseInt(e.target.value, 10) })
              }
              className="bevel-input min-h-10 w-full px-3 text-sm"
            >
              <option value={1}>Monday</option>
              <option value={0}>Sunday</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
              Bill reminder lead (days)
            </label>
            <input
              type="number"
              min={0}
              max={14}
              value={settings.reminder_days_before}
              onChange={(e) => {
                const v = Number.parseInt(e.target.value, 10);
                if (v >= 0 && v <= 14) void updateSettings({ reminder_days_before: v });
              }}
              className="bevel-input min-h-10 w-full px-3 text-sm font-semibold tabular-readout"
            />
          </div>
        </div>
      </GlassCard>

      {/* Backup & Demo Mode */}
      <GlassCard className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-ink">Backup &amp; demo mode</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Your budget stays privately on this device. Export anytime.
            </p>
          </div>
          <div className="flex items-center gap-1.5 rounded-full bg-elevated px-3 py-1 text-xs font-semibold text-ink-secondary">
            <LedPip tone={mode === "demo" ? "ai" : isOnline ? "mint" : "hollow"} />
            <span>{mode === "demo" ? "Demo mode" : "Private local"}</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <HardwareButton
            variant="neutral"
            size="sm"
            onClick={() => {
              downloadFile(`saldo-backup-${today}.json`, exportJSON(), "application/json");
              setStatusMessage("Downloaded JSON backup.");
            }}
          >
            Export JSON
          </HardwareButton>
          <HardwareButton
            variant="neutral"
            size="sm"
            onClick={() => {
              downloadFile(`saldo-ledger-${today}.csv`, exportCSV(), "text/csv;charset=utf-8");
              setStatusMessage("Downloaded CSV spreadsheet.");
            }}
          >
            Export CSV
          </HardwareButton>
          <HardwareButton variant="ai" size="sm" onClick={() => fileInputRef.current?.click()}>
            Restore backup
          </HardwareButton>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
          />
          {mode === "demo" ? (
            <HardwareButton
              variant="shu"
              size="sm"
              onClick={async () => {
                await exitDemoMode();
                setStatusMessage("Returned to your personal budget.");
              }}
            >
              Exit demo
            </HardwareButton>
          ) : (
            <HardwareButton
              variant="ghost"
              size="sm"
              onClick={async () => {
                await enterDemoMode();
                setStatusMessage("Loaded live demo budget.");
              }}
            >
              Try demo data
            </HardwareButton>
          )}
          <HardwareButton variant="ghost" size="sm" onClick={() => router.push("/setup")}>
            Re-run setup
          </HardwareButton>
        </div>
      </GlassCard>

      {/* Storage Details + Wipe */}
      <GlassCard className="divide-y divide-subtle overflow-hidden">
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-bold text-ink">
            <span>Device storage &amp; sync details</span>
            <ChevronDownIcon className="h-4 w-4 text-ink-muted transition-transform group-open:rotate-180" />
          </summary>
          <div className="space-y-2 px-5 pb-4 text-xs leading-relaxed text-ink-secondary">
            <p>
              Timezone: <span className="font-mono font-semibold text-ink">{settings.timezone}</span> ·
              Pending sync queue:{" "}
              <span className="font-mono font-semibold text-ink">{state.outbox_count}</span>
            </p>
            <p>
              Install Saldo via <strong>Share → Add to Home Screen</strong> on iOS for full-screen
              app mode and reliable offline storage.
            </p>
          </div>
        </details>

        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <span className="text-sm font-medium text-ink-secondary">
            Clear personal data on this device
          </span>
          {!confirmWipe ? (
            <HardwareButton variant="ghost" size="sm" onClick={() => setConfirmWipe(true)}>
              Reset data
            </HardwareButton>
          ) : (
            <div className="flex gap-2">
              <HardwareButton
                variant="shu"
                size="sm"
                onClick={async () => {
                  await wipePersonalData();
                  setConfirmWipe(false);
                  router.push("/");
                }}
              >
                Confirm wipe
              </HardwareButton>
              <HardwareButton variant="ghost" size="sm" onClick={() => setConfirmWipe(false)}>
                Cancel
              </HardwareButton>
            </div>
          )}
        </div>
      </GlassCard>
    </div>
  );
}
