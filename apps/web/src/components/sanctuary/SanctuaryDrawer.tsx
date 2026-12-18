"use client";

import { useEffect, useId, useRef } from "react";
import { CloseIcon, CheckIcon } from "@/components/hardware/Icons";
import { MoonGlyph, SparkleGlyph, SunGlyph } from "@/components/icons/SaldoGlyphs";
import { SaloSanctuaryScene } from "@/components/sanctuary/SaloSanctuaryScene";
import { useToyGame } from "@/lib/toy/gameState";
import { playSwitchSnap } from "@/lib/toy/soundEngine";

export function SanctuaryDrawer() {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const {
    sanctuaryOpen,
    closeSanctuary,
    saloMood,
    streakCount,
    theme,
    setTheme,
    cosmetics,
    toggleCosmetic,
    worldProps,
    stageTitle,
    unlockedMilestoneCount,
    milestones,
  } = useToyGame();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (sanctuaryOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [sanctuaryOpen]);

  // Safari fallback for <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
      pressedOutside = false;
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  const cosmeticCards = [
    {
      id: "scarf" as const,
      name: "Amber Scarf",
      unlockCopy: "3-day calm streak",
      unlocked: cosmetics.unlocked.scarf,
      equipped: cosmetics.equipped.scarf,
    },
    {
      id: "glasses" as const,
      name: "Gold Glasses",
      unlockCopy: "Set a savings goal",
      unlocked: cosmetics.unlocked.glasses,
      equipped: cosmetics.equipped.glasses,
    },
    {
      id: "crown" as const,
      name: "Star Crown",
      unlockCopy: "7-day calm streak",
      unlocked: cosmetics.unlocked.crown,
      equipped: cosmetics.equipped.crown,
    },
  ];

  const worldItems = [
    { name: "Shrine Lantern", hint: "Pay any monthly bill", active: worldProps.lanternLit },
    { name: "Moon Pond", hint: "Protect a savings goal", active: worldProps.pondUnlocked },
    { name: "Sky Lanterns", hint: "Keep a 3-day calm streak", active: worldProps.skyLanterns },
    { name: "Blossom Tree", hint: "Beat a variable bill estimate", active: worldProps.blossomTree },
  ];

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={(e) => {
        e.currentTarget.returnValue = "";
        closeSanctuary();
      }}
      className="bevel-dialog fixed inset-x-0 bottom-0 mx-auto mt-auto mb-0 w-full max-w-[460px] sm:inset-0 sm:m-auto"
    >
      <div className="bevel-card flex max-h-[90dvh] flex-col overflow-y-auto rounded-t-[28px] rounded-b-none sm:rounded-[28px]">
        {/* Live Sanctuary Preview Header */}
        <div className="relative overflow-hidden rounded-t-[28px]">
          <SaloSanctuaryScene
            mood={saloMood}
            streakCount={streakCount}
            wearables={cosmetics.equipped}
            worldProps={worldProps}
            compact
          />
          <button
            type="button"
            onClick={() => {
              playSwitchSnap();
              closeSanctuary();
            }}
            aria-label="Close sanctuary"
            className="bevel-dock absolute top-3.5 right-3.5 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-ink"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
          <div className="bevel-dock absolute top-3.5 left-3.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-ink">
            <SparkleGlyph className="h-3.5 w-3.5 text-gold" />
            <span>Salo · {stageTitle}</span>
          </div>
        </div>

        <div className="space-y-5 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
          <div>
            <h2 id={titleId} className="text-lg font-bold tracking-[-0.02em] text-ink">
              Salo&apos;s Sanctuary
            </h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Real financial wins unlock outfits and grow Salo&apos;s island ({unlockedMilestoneCount}/{milestones.length} milestones).
            </p>
          </div>

          {/* Wearable Cosmetics */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-ink-muted">Wearables on Salo</div>
            <div className="grid grid-cols-3 gap-2">
              {cosmeticCards.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={!item.unlocked}
                  onClick={() => toggleCosmetic(item.id)}
                  className={`flex flex-col items-start rounded-2xl border p-3 text-left transition-all ${
                    item.equipped
                      ? "cursor-pointer border-mint bg-mint-soft"
                      : item.unlocked
                        ? "cursor-pointer border-hairline bg-elevated hover:border-frame"
                        : "cursor-not-allowed border-subtle bg-elevated/45 opacity-55"
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="text-xs font-bold text-ink">{item.name}</span>
                    {item.equipped && <CheckIcon className="h-3.5 w-3.5 text-mint" />}
                  </div>
                  <span className="mt-1 text-[10px] leading-snug text-ink-muted">
                    {item.unlocked ? (item.equipped ? "Wearing" : "Tap to wear") : item.unlockCopy}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Sanctuary World Props */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-ink-muted">Living island unlocks</div>
            <div className="grid grid-cols-2 gap-2">
              {worldItems.map((prop) => (
                <div
                  key={prop.name}
                  className={`flex items-center justify-between rounded-2xl border px-3 py-2.5 ${
                    prop.active
                      ? "border-hairline bg-elevated"
                      : "border-subtle bg-elevated/40 opacity-55"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-ink">{prop.name}</div>
                    <div className="truncate text-[10px] text-ink-muted">{prop.hint}</div>
                  </div>
                  {prop.active && (
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-mint-soft text-mint">
                      <CheckIcon className="h-3 w-3" />
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Atmosphere Switch */}
          <div className="flex items-center justify-between rounded-2xl border border-subtle bg-elevated px-3.5 py-2.5">
            <div>
              <div className="text-xs font-semibold text-ink">Atmosphere</div>
              <div className="text-[11px] text-ink-muted">Switch Midnight OLED or Daylight</div>
            </div>
            <div className="bevel-segment inline-flex">
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  theme === "dark" ? "bg-surface text-ink shadow-xs" : "text-ink-muted"
                }`}
              >
                <MoonGlyph className="h-3.5 w-3.5" />
                <span>Midnight</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  theme === "light" ? "bg-surface text-ink shadow-xs" : "text-ink-muted"
                }`}
              >
                <SunGlyph className="h-3.5 w-3.5" />
                <span>Daylight</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
