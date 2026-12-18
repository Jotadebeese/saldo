"use client";

import { useEffect, useId, useRef } from "react";
import { SaloMascot, type SaloMood, type SaloWearables } from "@/components/mascot/SaloMascot";

export interface SanctuaryWorldProps {
  lanternLit: boolean;
  pondUnlocked: boolean;
  blossomTree: boolean;
  skyLanterns: boolean;
}

interface Firefly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
  tone: "gold" | "mint" | "blossom" | "rain";
}

/**
 * Full-bleed Living Sanctuary Hero Stage.
 * Combines a layered atmospheric SVG world (mood sky, moonlight hills,
 * real-data unlocked world props) + a lightweight pointer-events-none 60fps
 * firefly/petal/rain particle overlay + sculpted Salo fox-spirit right on his knoll.
 */
export function SaloSanctuaryScene({
  mood,
  streakCount,
  wearables,
  worldProps,
  burstSeq = 0,
  onPokeSalo,
  compact = false,
}: {
  mood: SaloMood;
  streakCount: number;
  wearables: SaloWearables;
  worldProps: SanctuaryWorldProps;
  burstSeq?: number;
  onPokeSalo?: () => void;
  compact?: boolean;
}) {
  const uid = useId().replaceAll(":", "");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Firefly[]>([]);
  const lastBurstRef = useRef(0);

  const skyTop =
    mood === "alert"
      ? "var(--sky-alert-top)"
      : mood === "tight"
        ? "var(--sky-tight-top)"
        : mood === "steady"
          ? "var(--sky-steady-top)"
          : "var(--sky-thriving-top)";

  const skyMid =
    mood === "alert"
      ? "var(--sky-alert-mid)"
      : mood === "tight"
        ? "var(--sky-tight-mid)"
        : mood === "steady"
          ? "var(--sky-steady-mid)"
          : "var(--sky-thriving-mid)";

  const skyBot =
    mood === "alert"
      ? "var(--sky-alert-bot)"
      : mood === "tight"
        ? "var(--sky-tight-bot)"
        : mood === "steady"
          ? "var(--sky-steady-bot)"
          : "var(--sky-thriving-bot)";

  // 60fps gentle ambient fireflies / blossoms / rain (strictly pointer-events-none so scroll never locks!)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) return;

    const styles = getComputedStyle(document.documentElement);
    const getVar = (name: string, fb: string) => styles.getPropertyValue(name).trim() || fb;
    const colors = {
      gold: getVar("--accent-gold", "rgb(251, 191, 36)"),
      mint: getVar("--accent-mint", "rgb(46, 229, 157)"),
      blossom: getVar("--blossom-hi", "rgb(255, 209, 220)"),
      rain: getVar("--accent-blue", "rgb(86, 168, 255)"),
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const w0 = canvas.clientWidth || 390;
    const h0 = canvas.clientHeight || 200;
    const isRain = mood === "alert";
    const count = isRain ? 28 : worldProps.blossomTree ? 22 : 16;

    particlesRef.current = Array.from({ length: count }, (_, idx) => ({
      x: Math.random() * w0,
      y: Math.random() * h0,
      vx: isRain ? -1.4 : (Math.random() - 0.5) * 0.35,
      vy: isRain ? 4.2 + Math.random() * 2.5 : -0.15 - Math.random() * 0.25,
      r: isRain ? 1.5 : 1.4 + Math.random() * 2.1,
      phase: Math.random() * Math.PI * 2,
      tone: isRain
        ? "rain"
        : worldProps.blossomTree && idx % 3 === 0
          ? "blossom"
          : idx % 2 === 0
            ? "gold"
            : "mint",
    }));

    let rafId = 0;
    const tick = () => {
      const w = canvas.clientWidth || 390;
      const h = canvas.clientHeight || 200;
      ctx.clearRect(0, 0, w, h);

      for (const p of particlesRef.current) {
        p.phase += 0.03;
        p.x += p.vx + (p.tone === "rain" ? 0 : Math.sin(p.phase) * 0.22);
        p.y += p.vy;

        if (p.tone === "rain") {
          if (p.y > h + 10) {
            p.y = -10;
            p.x = Math.random() * (w + 40);
          }
          ctx.strokeStyle = colors.rain;
          ctx.globalAlpha = 0.28;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - 4, p.y + 11);
          ctx.stroke();
        } else {
          if (p.y < -8) {
            p.y = h + 6;
            p.x = Math.random() * w;
          }
          if (p.x < -8) p.x = w + 8;
          if (p.x > w + 8) p.x = -8;
          const pulse = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(p.phase * 1.4));
          ctx.save();
          ctx.globalAlpha = pulse;
          ctx.fillStyle = colors[p.tone];
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [mood, worldProps.blossomTree]);

  // Burst extra fireflies upward when Salo celebrates or is poked
  useEffect(() => {
    if (burstSeq === 0 || burstSeq === lastBurstRef.current) return;
    lastBurstRef.current = burstSeq;
    const canvas = canvasRef.current;
    const w = canvas ? canvas.clientWidth || 390 : 390;
    const h = canvas ? canvas.clientHeight || 200 : 200;
    for (let i = 0; i < 6; i += 1) {
      if (particlesRef.current.length < 34) {
        particlesRef.current.push({
          x: w * 0.5 + (Math.random() - 0.5) * 90,
          y: h * 0.65,
          vx: (Math.random() - 0.5) * 0.9,
          vy: -0.7 - Math.random() * 0.7,
          r: 2.2 + Math.random() * 1.6,
          phase: Math.random() * Math.PI * 2,
          tone: i % 2 === 0 ? "gold" : "mint",
        });
      }
    }
  }, [burstSeq]);

  return (
    <div
      className={`relative w-full overflow-hidden ${
        compact ? "h-44 sm:h-48" : "h-52 sm:h-60"
      }`}
    >
      {/* Multi-Layered Illustrated Sanctuary World */}
      <svg
        viewBox="0 0 420 220"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${uid}-sky`} x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor={skyTop} />
            <stop offset="62%" stopColor={skyMid} />
            <stop offset="100%" stopColor={skyBot} />
          </linearGradient>

          <linearGradient id={`${uid}-near`} x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor="var(--hill-near-top)" />
            <stop offset="100%" stopColor="var(--hill-near-bot)" />
          </linearGradient>

          <radialGradient id={`${uid}-moon-glow`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--moon-core)" stopOpacity="0.45" />
            <stop offset="100%" stopColor="var(--moon-core)" stopOpacity="0" />
          </radialGradient>

          <radialGradient id={`${uid}-lantern-glow`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--accent-gold)" stopOpacity="0.58" />
            <stop offset="100%" stopColor="var(--accent-gold)" stopOpacity="0" />
          </radialGradient>

          <linearGradient id={`${uid}-pond`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--pond-hi)" />
            <stop offset="100%" stopColor="var(--pond-lo)" />
          </linearGradient>

          <linearGradient id={`${uid}-blossom`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--blossom-hi)" />
            <stop offset="100%" stopColor="var(--blossom-lo)" />
          </linearGradient>
        </defs>

        {/* Atmospheric Sky */}
        <rect x="0" y="0" width="420" height="220" fill={`url(#${uid}-sky)`} />

        {/* Subtle Twinkling Stars */}
        <g fill="var(--moon-core)" opacity="0.55">
          <circle cx="48" cy="34" r="1.2" />
          <circle cx="94" cy="22" r="0.9" />
          <circle cx="152" cy="40" r="1.1" />
          <circle cx="246" cy="28" r="1" />
          <circle cx="302" cy="48" r="1.3" />
          <circle cx="378" cy="30" r="1" />
          <circle cx="28" cy="72" r="0.9" />
          <circle cx="394" cy="70" r="1.1" />
        </g>

        {/* Crescent Moon / Morning Sun (positioned cleanly below floating top-right badge) */}
        <g>
          <circle cx="310" cy="84" r="30" fill={`url(#${uid}-moon-glow)`} className="glow-pulse" />
          <circle cx="310" cy="84" r="10.5" fill="var(--moon-core)" opacity="0.92" />
        </g>

        {/* Sky Lanterns (unlocked at 3+ day calm streak) */}
        {worldProps.skyLanterns && (
          <g className="lantern-drift">
            <circle cx="136" cy="74" r="11" fill={`url(#${uid}-lantern-glow)`} />
            <rect x="132.5" y="68" width="7" height="9.5" rx="3" fill="var(--accent-gold)" opacity="0.9" />
            <circle cx="268" cy="78" r="9.5" fill={`url(#${uid}-lantern-glow)`} />
            <rect x="265" y="73" width="6" height="8" rx="2.5" fill="var(--accent-gold)" opacity="0.82" />
          </g>
        )}

        {/* Distant Layered Hills */}
        <path
          d="M0 156 Q95 104 205 138 T420 126 L420 220 L0 220 Z"
          fill="var(--hill-far)"
        />
        <path
          d="M0 166 Q128 128 242 154 T420 144 L420 220 L0 220 Z"
          fill="var(--hill-mid)"
        />

        {/* Golden Blossom Tree (left hill — blooms when you beat a variable bill estimate!) */}
        {worldProps.blossomTree && (
          <g>
            <path
              d="M84 176 C86 156, 82 142, 72 130 M83 154 C93 148, 102 142, 107 134"
              stroke="var(--trunk-color)"
              strokeWidth="4"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx="70" cy="126" r="17" fill={`url(#${uid}-blossom)`} opacity="0.86" />
            <circle cx="90" cy="123" r="14.5" fill={`url(#${uid}-blossom)`} opacity="0.78" />
            <circle cx="105" cy="133" r="12" fill={`url(#${uid}-blossom)`} opacity="0.72" />
            <circle cx="58" cy="135" r="11" fill={`url(#${uid}-blossom)`} opacity="0.65" />
          </g>
        )}

        {/* Warm Shrine Lantern (right knoll — lights up when bills are settled!) */}
        <g opacity={worldProps.lanternLit ? 1 : 0.35}>
          {worldProps.lanternLit && (
            <circle cx="334" cy="134" r="30" fill={`url(#${uid}-lantern-glow)`} className="glow-pulse" />
          )}
          <rect x="331.5" y="142" width="5" height="32" rx="2" fill="var(--trunk-color)" />
          <path d="M323 130 L334 123 L345 130 Z" fill="var(--trunk-color)" />
          <rect
            x="327"
            y="130"
            width="14"
            height="13"
            rx="2.5"
            fill={worldProps.lanternLit ? "var(--accent-gold)" : "var(--bg-inset)"}
          />
        </g>

        {/* Foreground Sanctuary Knoll */}
        <path
          d="M0 178 Q125 148 210 156 Q315 166 420 154 L420 220 L0 220 Z"
          fill={`url(#${uid}-near)`}
        />

        {/* Crystal Moon Pond (unlocked when monthly savings goal > 0) */}
        {worldProps.pondUnlocked && (
          <g>
            <ellipse cx="322" cy="188" rx="48" ry="11" fill={`url(#${uid}-pond)`} />
            <path
              d="M298 186 Q320 183 344 186"
              stroke="var(--moon-core)"
              strokeOpacity="0.45"
              strokeWidth="1.2"
              strokeLinecap="round"
              fill="none"
            />
          </g>
        )}
      </svg>

      {/* Lightweight 60fps Atmospheric Particles (pointer-events-none: NEVER blocks scrolling!) */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      />

      {/* Sculpted Salo Guardian Perched Center-Stage */}
      <div className="absolute inset-x-0 bottom-1.5 flex justify-center">
        <SaloMascot
          mood={mood}
          streakCount={streakCount}
          wearables={wearables}
          size={compact ? "md" : "lg"}
          onPoke={onPokeSalo}
        />
      </div>
    </div>
  );
}
