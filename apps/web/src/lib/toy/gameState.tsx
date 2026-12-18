"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { addDays, dayOfWeek, diffDays, type CivilDate } from "@/lib/ledger-engine";
import { useLedger } from "@/components/providers/LedgerProvider";
import type { SaloMood, SaloWearables } from "@/components/mascot/SaloMascot";
import type { SanctuaryWorldProps } from "@/components/sanctuary/SaloSanctuaryScene";
import { formatMoneyDisplay } from "@/lib/storage/fx-defaults";
import {
  isSfxEnabled,
  playCoinRain,
  playExpensePop,
  playStampVictory,
  playSwitchSnap,
  setSfxEnabled,
} from "./soundEngine";

export type AppTheme = "dark" | "light";
export type CosmeticId = "scarf" | "glasses" | "crown";

export interface DayPaceTile {
  date: CivilDate;
  shortLabel: string;
  state: "calm" | "today_calm" | "over" | "future";
}

export interface CompanionMilestone {
  id: string;
  title: string;
  hint: string;
  unlocked: boolean;
  tone: "mint" | "ai" | "gold" | "shu";
}

export interface CompanionToast {
  id: number;
  headline: string;
  subline: string;
  tone: "mint" | "ai" | "gold" | "shu";
}

export interface CompanionContextValue {
  theme: AppTheme;
  setTheme: (next: AppTheme) => void;
  toggleTheme: () => void;
  sfxOn: boolean;
  toggleSfx: () => void;
  saloMood: SaloMood;
  saloHeadline: string;
  activeInsight: string;
  cycleInsight: () => void;
  streakCount: number;
  paceScore: number;
  weekTiles: DayPaceTile[];
  milestones: CompanionMilestone[];
  unlockedMilestoneCount: number;
  stageTitle: string;
  stageProgressPct: number;
  billBonusSavedMinor: number;
  worldProps: SanctuaryWorldProps;
  cosmetics: {
    unlocked: Record<CosmeticId, boolean>;
    equipped: SaloWearables;
  };
  toggleCosmetic: (id: CosmeticId) => void;
  sanctuaryOpen: boolean;
  openSanctuary: () => void;
  closeSanctuary: () => void;
  burstSeq: number;
  triggerBurst: () => void;
  toast: CompanionToast | null;
  dismissToast: () => void;
  announceExpense: (amountMinor: number, currency: string, category: string) => void;
  announceIncome: (amountMinor: number, currency: string, label: string) => void;
  announceBillPaid: (billName: string, savedDeltaBaseMinor: number, baseCurrency: string) => void;
}

const THEME_KEY = "saldo_theme_v1";
const COSMETICS_KEY = "saldo_cosmetics_v1";
const SHORT_DAYS = ["S", "M", "T", "W", "T", "F", "S"] as const;

const CompanionContext = createContext<CompanionContextValue | null>(null);

export function ToyGameProvider({ children }: { children: ReactNode }) {
  const { activeSummary, activeBills, activeTransactions, today } = useLedger();

  const [theme, setThemeState] = useState<AppTheme>("dark");
  const [sfxOn, setSfxOn] = useState(true);
  const [insightIndex, setInsightIndex] = useState(0);
  const [celebratingUntil, setCelebratingUntil] = useState(0);
  const [burstSeq, setBurstSeq] = useState(0);
  const [sanctuaryOpen, setSanctuaryOpen] = useState(false);
  const [toast, setToast] = useState<CompanionToast | null>(null);
  const [cosmeticPrefs, setCosmeticPrefs] = useState<Record<CosmeticId, boolean>>({
    scarf: true,
    glasses: false,
    crown: true,
  });

  useEffect(() => {
    setSfxOn(isSfxEnabled());
    if (typeof window !== "undefined") {
      const savedTheme = window.localStorage.getItem(THEME_KEY);
      if (savedTheme === "light" || savedTheme === "dark") {
        setThemeState(savedTheme);
        document.documentElement.dataset.theme = savedTheme;
      } else {
        document.documentElement.dataset.theme = "dark";
      }
      try {
        const rawCos = window.localStorage.getItem(COSMETICS_KEY);
        if (rawCos) {
          const parsed = JSON.parse(rawCos) as Partial<Record<CosmeticId, boolean>>;
          setCosmeticPrefs((prev) => ({
            scarf: parsed.scarf ?? prev.scarf,
            glasses: parsed.glasses ?? prev.glasses,
            crown: parsed.crown ?? prev.crown,
          }));
        }
      } catch {
        // Ignore malformed cosmetic prefs
      }
    }
  }, []);

  const setTheme = useCallback((next: AppTheme) => {
    playSwitchSnap();
    setThemeState(next);
    if (typeof window !== "undefined") {
      document.documentElement.dataset.theme = next;
      window.localStorage.setItem(THEME_KEY, next);
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [setTheme, theme]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!celebratingUntil) return;
    const remaining = celebratingUntil - Date.now();
    if (remaining <= 0) {
      setCelebratingUntil(0);
      return;
    }
    const timer = window.setTimeout(() => setCelebratingUntil(0), remaining);
    return () => window.clearTimeout(timer);
  }, [celebratingUntil]);

  const toggleSfx = useCallback(() => {
    setSfxOn((prev) => {
      const next = !prev;
      setSfxEnabled(next);
      if (next) playSwitchSnap();
      return next;
    });
  }, []);

  const pushToast = useCallback((headline: string, subline: string, tone: CompanionToast["tone"]) => {
    setToast({ id: Date.now() + Math.random(), headline, subline, tone });
  }, []);

  const triggerBurst = useCallback(() => {
    setBurstSeq((n) => n + 1);
  }, []);

  const dailySpendMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of activeTransactions) {
      if (tx.type !== "expense") continue;
      map.set(tx.occurred_on, (map.get(tx.occurred_on) ?? 0) + tx.base_amount_minor);
    }
    return map;
  }, [activeTransactions]);

  const { weekTiles, streakCount } = useMemo(() => {
    if (!activeSummary) {
      return { weekTiles: [] as DayPaceTile[], streakCount: 0 };
    }
    const start = activeSummary.week_start;
    const weekDaysCount = Math.max(1, diffDays(activeSummary.week_start, activeSummary.week_end) + 1);
    const idealDailyCap =
      activeSummary.week_allowance_minor > 0
        ? Math.floor(activeSummary.week_allowance_minor / weekDaysCount)
        : 0;
    const calmThreshold = Math.max(idealDailyCap, Math.floor((idealDailyCap * 135) / 100));

    const tiles: DayPaceTile[] = [];
    for (let i = 0; i < 7; i += 1) {
      const d = addDays(start, i);
      const dow = dayOfWeek(d);
      const deltaFromToday = diffDays(today, d);
      const spent = dailySpendMap.get(d) ?? 0;

      let tileState: DayPaceTile["state"];
      if (deltaFromToday > 0) {
        tileState = "future";
      } else if (deltaFromToday === 0) {
        tileState =
          activeSummary.is_week_over_cap || activeSummary.is_cycle_deficit
            ? "over"
            : spent <= calmThreshold
              ? "today_calm"
              : "over";
      } else {
        tileState = spent <= calmThreshold ? "calm" : "over";
      }

      tiles.push({
        date: d,
        shortLabel: SHORT_DAYS[dow] ?? "·",
        state: tileState,
      });
    }

    let streak = 0;
    const lookbackStart =
      activeTransactions.length > 0
        ? activeTransactions.reduce(
            (minDate, tx) => (tx.occurred_on < minDate ? tx.occurred_on : minDate),
            start,
          )
        : start;
    const boundedStart = diffDays(start, lookbackStart) < -7 ? addDays(start, -7) : lookbackStart;
    const maxLookback = Math.min(14, Math.max(1, diffDays(boundedStart, today) + 1));
    for (let back = 0; back < maxLookback; back += 1) {
      const checkDate = addDays(today, -back);
      const spent = dailySpendMap.get(checkDate) ?? 0;
      const isOverToday =
        back === 0 && (activeSummary.is_week_over_cap || activeSummary.is_cycle_deficit);
      if (!isOverToday && spent <= calmThreshold) {
        streak += 1;
      } else {
        break;
      }
    }

    return { weekTiles: tiles, streakCount: streak };
  }, [activeSummary, activeTransactions, dailySpendMap, today]);

  const billBonusSavedMinor = useMemo(() => {
    let saved = 0;
    for (const b of activeBills) {
      if (b.status === "paid" && b.actual_base_minor !== null) {
        const delta = b.expected_base_minor - b.actual_base_minor;
        if (delta > 0) saved += delta;
      }
    }
    return saved;
  }, [activeBills]);

  const weekRemainingRatio = useMemo(() => {
    if (!activeSummary) return 1;
    if (activeSummary.is_week_over_cap || activeSummary.is_cycle_deficit) return 0;
    if (activeSummary.week_allowance_minor <= 0) return 1;
    return Math.min(1, Math.max(0, activeSummary.week_remaining_minor / activeSummary.week_allowance_minor));
  }, [activeSummary]);

  const paceScore = useMemo(() => {
    if (!activeSummary) return 100;
    if (activeSummary.is_cycle_deficit) return 22;
    if (activeSummary.is_week_over_cap) return 42;
    const nonSkippedBills = activeBills.filter((b) => b.status !== "skipped");
    const paidRatio =
      nonSkippedBills.length > 0
        ? nonSkippedBills.filter((b) => b.status === "paid").length / nonSkippedBills.length
        : 1;
    const streakBoost = Math.min(1, streakCount / 5);
    const raw = Math.round(weekRemainingRatio * 55 + paidRatio * 25 + streakBoost * 20);
    return Math.max(30, Math.min(100, raw));
  }, [activeBills, activeSummary, streakCount, weekRemainingRatio]);

  const saloMood: SaloMood = useMemo(() => {
    if (celebratingUntil > Date.now()) return "celebrate";
    if (!activeSummary) return "thriving";
    if (activeSummary.is_cycle_deficit || activeSummary.is_week_over_cap) return "alert";
    if (weekRemainingRatio < 0.25) return "tight";
    if (weekRemainingRatio >= 0.55) return "thriving";
    return "steady";
  }, [activeSummary, celebratingUntil, weekRemainingRatio]);

  const saloHeadline = useMemo(() => {
    if (saloMood === "celebrate") return "Sanctuary glowing";
    if (saloMood === "alert") return "Rainy week ahead";
    if (saloMood === "tight") return "Cozy tight pace";
    if (saloMood === "thriving") return "Smooth sailing";
    return "Steady rhythm";
  }, [saloMood]);

  // Real-data Sanctuary World Props & Cosmetics
  const worldProps = useMemo<SanctuaryWorldProps>(
    () => ({
      lanternLit: activeBills.some((b) => b.status === "paid"),
      pondUnlocked: Boolean(activeSummary && activeSummary.savings_target_minor > 0),
      blossomTree: billBonusSavedMinor > 0,
      skyLanterns: streakCount >= 3,
    }),
    [activeBills, activeSummary, billBonusSavedMinor, streakCount],
  );

  const unlockedCosmetics = useMemo<Record<CosmeticId, boolean>>(
    () => ({
      scarf: streakCount >= 3,
      glasses: Boolean(activeSummary && activeSummary.savings_target_minor > 0),
      crown: streakCount >= 7,
    }),
    [activeSummary, streakCount],
  );

  const equippedCosmetics = useMemo<SaloWearables>(
    () => ({
      scarf: unlockedCosmetics.scarf && cosmeticPrefs.scarf,
      glasses: unlockedCosmetics.glasses && cosmeticPrefs.glasses,
      crown: unlockedCosmetics.crown && cosmeticPrefs.crown,
      umbrella: saloMood === "alert",
    }),
    [cosmeticPrefs, saloMood, unlockedCosmetics],
  );

  const toggleCosmetic = useCallback(
    (id: CosmeticId) => {
      if (!unlockedCosmetics[id]) return;
      playSwitchSnap();
      setCosmeticPrefs((prev) => {
        const next = { ...prev, [id]: !prev[id] };
        if (typeof window !== "undefined") {
          window.localStorage.setItem(COSMETICS_KEY, JSON.stringify(next));
        }
        return next;
      });
      triggerBurst();
    },
    [triggerBurst, unlockedCosmetics],
  );

  const insights = useMemo(() => {
    if (!activeSummary) {
      return ["Lock bills first, then spend what's left without guilt."];
    }
    const base = activeSummary.base_currency;
    const list: string[] = [];

    if (activeSummary.is_cycle_deficit) {
      list.push("Monthly bills and savings exceed expected income — review your Plan.");
    } else if (activeSummary.is_week_over_cap) {
      list.push(
        `${formatMoneyDisplay(Math.abs(activeSummary.week_remaining_minor), base, { hideZeroDecimals: true })} over this week's pace — next week auto-adjusts so bills stay safe.`,
      );
    } else {
      list.push(
        `About ${formatMoneyDisplay(activeSummary.daily_pace_minor, base, { hideZeroDecimals: true })}/day for the next ${activeSummary.week_days_remaining} days keeps Salo's sky clear.`,
      );
    }

    const nextVariable = activeBills
      .filter((b) => b.status === "pending" && b.is_variable)
      .sort((a, b) => a.due_date.localeCompare(b.due_date))[0];
    if (nextVariable) {
      const days = diffDays(today, nextVariable.due_date);
      const dueCopy = days <= 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
      list.push(
        `${nextVariable.name} is due ${dueCopy} — beat ${formatMoneyDisplay(nextVariable.expected_base_minor, base, { hideZeroDecimals: true })} to bloom Salo's golden tree.`,
      );
    }

    if (billBonusSavedMinor > 0) {
      list.push(
        `You beat bill estimates by ${formatMoneyDisplay(billBonusSavedMinor, base, { hideZeroDecimals: true })} — Salo's blossom tree is in full bloom.`,
      );
    }

    if (streakCount >= 2) {
      list.push(
        `${streakCount} consecutive calm-pace days. Unspent cash rolls directly into next week.`,
      );
    }

    return list;
  }, [activeBills, activeSummary, billBonusSavedMinor, streakCount, today]);

  const activeInsight = insights[insightIndex % insights.length] ?? insights[0]!;
  const cycleInsight = useCallback(() => {
    setInsightIndex((n) => (n + 1) % Math.max(1, insights.length));
    triggerBurst();
  }, [insights.length, triggerBurst]);

  const milestones = useMemo<CompanionMilestone[]>(() => {
    const nonSkipped = activeBills.filter((b) => b.status !== "skipped");
    const allBillsPaid = nonSkipped.length > 0 && nonSkipped.every((b) => b.status === "paid");
    const hasSinkingPaid = activeBills.some((b) => b.is_sinking_allocation && b.status === "paid");
    const hasForeign =
      activeSummary !== null &&
      (activeTransactions.some((t) => t.currency !== activeSummary.base_currency) ||
        activeBills.some((b) => b.currency !== activeSummary.base_currency));
    const todaySpend = dailySpendMap.get(today) ?? 0;

    return [
      {
        id: "calm-3",
        title: "3-Day Calm Streak",
        hint: "Unlocks Scarf & Sky Lanterns",
        unlocked: streakCount >= 3,
        tone: "mint",
      },
      {
        id: "calm-7",
        title: "Full Calm Week",
        hint: "Unlocks Salo's Star Crown",
        unlocked: streakCount >= 7,
        tone: "gold",
      },
      {
        id: "bill-sniper",
        title: "Beat the Estimate",
        hint: "Blooms the Golden Blossom Tree",
        unlocked: billBonusSavedMinor > 0,
        tone: "gold",
      },
      {
        id: "vault-locked",
        title: "Bills Protected",
        hint: "Settle all bills for this cycle",
        unlocked: allBillsPaid,
        tone: "ai",
      },
      {
        id: "zero-spend",
        title: "Zero-Spend Day",
        hint: "Keep today at zero spend",
        unlocked: todaySpend === 0 && Boolean(activeSummary && !activeSummary.is_week_over_cap),
        tone: "mint",
      },
      {
        id: "future-saver",
        title: "Future Ready",
        hint: "Fund an annual or quarterly reserve",
        unlocked: hasSinkingPaid,
        tone: "ai",
      },
      {
        id: "savings-goal",
        title: "Savings Protected",
        hint: "Unlocks Moon Pond & Glasses",
        unlocked: Boolean(activeSummary && activeSummary.savings_target_minor > 0),
        tone: "mint",
      },
      {
        id: "multi-fx",
        title: "Multi-Currency",
        hint: "Track a bill or spend in a second currency",
        unlocked: hasForeign,
        tone: "ai",
      },
    ];
  }, [activeBills, activeSummary, activeTransactions, billBonusSavedMinor, dailySpendMap, streakCount, today]);

  const unlockedMilestoneCount = useMemo(
    () => milestones.filter((m) => m.unlocked).length,
    [milestones],
  );

  const stageTitle =
    unlockedMilestoneCount >= 6
      ? "Luminary"
      : unlockedMilestoneCount >= 4
        ? "In Bloom"
        : unlockedMilestoneCount >= 2
          ? "Sprouting"
          : "Awakening";

  const stageProgressPct = Math.round((unlockedMilestoneCount / milestones.length) * 100);

  const triggerCelebrate = useCallback(() => {
    setCelebratingUntil(Date.now() + 3800);
    triggerBurst();
  }, [triggerBurst]);

  const announceExpense = useCallback(
    (amountMinor: number, currency: string, category: string) => {
      playExpensePop();
      const formatted = formatMoneyDisplay(amountMinor, currency, { hideZeroDecimals: true });
      pushToast(`Logged ${formatted}`, `Added to ${category} · weekly safe pace updated`, "ai");
    },
    [pushToast],
  );

  const announceIncome = useCallback(
    (amountMinor: number, currency: string, label: string) => {
      playCoinRain(4);
      triggerCelebrate();
      const formatted = formatMoneyDisplay(amountMinor, currency, { hideZeroDecimals: true });
      pushToast(`+${formatted} added`, `${label} lifted your weekly allowance`, "mint");
    },
    [pushToast, triggerCelebrate],
  );

  const announceBillPaid = useCallback(
    (billName: string, savedDeltaBaseMinor: number, baseCurrency: string) => {
      if (savedDeltaBaseMinor > 0) {
        playCoinRain(5);
        triggerCelebrate();
        const bonus = formatMoneyDisplay(savedDeltaBaseMinor, baseCurrency, {
          hideZeroDecimals: true,
        });
        pushToast(
          `${billName} paid · +${bonus} saved`,
          "Blossom tree bloomed & surplus dropped straight into your week.",
          "mint",
        );
      } else if (savedDeltaBaseMinor < 0) {
        playStampVictory();
        const over = formatMoneyDisplay(Math.abs(savedDeltaBaseMinor), baseCurrency, {
          hideZeroDecimals: true,
        });
        pushToast(
          `${billName} marked paid`,
          `${over} above estimate — weekly pace adjusted automatically.`,
          "gold",
        );
      } else {
        playStampVictory();
        triggerCelebrate();
        pushToast(`${billName} marked paid`, "Protected and settled for this cycle.", "mint");
      }
    },
    [pushToast, triggerCelebrate],
  );

  const value = useMemo<CompanionContextValue>(
    () => ({
      theme,
      setTheme,
      toggleTheme,
      sfxOn,
      toggleSfx,
      saloMood,
      saloHeadline,
      activeInsight,
      cycleInsight,
      streakCount,
      paceScore,
      weekTiles,
      milestones,
      unlockedMilestoneCount,
      stageTitle,
      stageProgressPct,
      billBonusSavedMinor,
      worldProps,
      cosmetics: {
        unlocked: unlockedCosmetics,
        equipped: equippedCosmetics,
      },
      toggleCosmetic,
      sanctuaryOpen,
      openSanctuary: () => {
        playSwitchSnap();
        setSanctuaryOpen(true);
      },
      closeSanctuary: () => setSanctuaryOpen(false),
      burstSeq,
      triggerBurst,
      toast,
      dismissToast: () => setToast(null),
      announceExpense,
      announceIncome,
      announceBillPaid,
    }),
    [
      theme,
      setTheme,
      toggleTheme,
      sfxOn,
      toggleSfx,
      saloMood,
      saloHeadline,
      activeInsight,
      cycleInsight,
      streakCount,
      paceScore,
      weekTiles,
      milestones,
      unlockedMilestoneCount,
      stageTitle,
      stageProgressPct,
      billBonusSavedMinor,
      worldProps,
      unlockedCosmetics,
      equippedCosmetics,
      toggleCosmetic,
      sanctuaryOpen,
      burstSeq,
      triggerBurst,
      toast,
      announceExpense,
      announceIncome,
      announceBillPaid,
    ],
  );

  return <CompanionContext.Provider value={value}>{children}</CompanionContext.Provider>;
}

export function useToyGame(): CompanionContextValue {
  const ctx = useContext(CompanionContext);
  if (!ctx) throw new Error("useToyGame must be used inside ToyGameProvider");
  return ctx;
}
