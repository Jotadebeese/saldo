"use client";

import { useId, useState } from "react";
import { playMascotChime } from "@/lib/toy/soundEngine";

export type SaloMood = "thriving" | "steady" | "tight" | "alert" | "celebrate";

export interface SaloWearables {
  scarf?: boolean;
  glasses?: boolean;
  crown?: boolean;
  umbrella?: boolean;
}

interface SaloMascotProps {
  mood: SaloMood;
  streakCount?: number;
  wearables?: SaloWearables;
  size?: "sm" | "md" | "lg";
  interactive?: boolean;
  onPoke?: () => void;
  className?: string;
}

const SIZE_MAP = {
  sm: 64,
  md: 96,
  lg: 132,
} as const;

/**
 * Salo — Sculpted cozy fox-spirit guardian rendered in pure retina SVG.
 * Zero raw hex colors (all stops reference semantic CSS variables in globals.css).
 * Features wagging tail, twitching ear, soulful blinking eyes, warm lantern orb,
 * and toggleable wearables earned from real Safe-to-Spend habits.
 */
export function SaloMascot({
  mood,
  streakCount = 0,
  wearables,
  size = "md",
  interactive = true,
  onPoke,
  className = "",
}: SaloMascotProps) {
  const uid = useId().replaceAll(":", "");
  const [hopSeq, setHopSeq] = useState(0);
  const [wink, setWink] = useState(false);

  const px = SIZE_MAP[size];
  const isHappy = mood === "celebrate" || wink;
  const isAlert = mood === "alert";
  const isTight = mood === "tight";
  const showUmbrella = Boolean(wearables?.umbrella) || isAlert;
  const showScarf = Boolean(wearables?.scarf);
  const showGlasses = Boolean(wearables?.glasses);
  const showCrown = Boolean(wearables?.crown) || streakCount >= 7;

  const auraVar =
    mood === "thriving" || mood === "celebrate"
      ? "var(--accent-mint)"
      : mood === "steady"
        ? "var(--accent-blue)"
        : mood === "tight"
          ? "var(--accent-gold)"
          : "var(--accent-red)";

  const handleTap = () => {
    if (!interactive) return;
    playMascotChime();
    setHopSeq((n) => n + 1);
    setWink(true);
    window.setTimeout(() => setWink(false), 760);
    onPoke?.();
  };

  const svg = (
    <svg
      width={px}
      height={px}
      viewBox="0 0 140 140"
      fill="none"
      aria-hidden="true"
      className="overflow-visible select-none"
    >
      <defs>
        <radialGradient id={`${uid}-aura`} cx="50%" cy="56%" r="48%">
          <stop offset="0%" stopColor={auraVar} stopOpacity="0.34" />
          <stop offset="65%" stopColor={auraVar} stopOpacity="0.08" />
          <stop offset="100%" stopColor={auraVar} stopOpacity="0" />
        </radialGradient>

        <radialGradient id={`${uid}-fur`} cx="38%" cy="28%" r="72%">
          <stop offset="0%" stopColor="var(--salo-fur-hi)" />
          <stop offset="56%" stopColor="var(--salo-fur-mid)" />
          <stop offset="100%" stopColor="var(--salo-fur-lo)" />
        </radialGradient>

        <linearGradient id={`${uid}-scarf`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="var(--salo-scarf-hi)" />
          <stop offset="100%" stopColor="var(--salo-scarf-lo)" />
        </linearGradient>

        <linearGradient id={`${uid}-leaf`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="var(--accent-mint-ring-hi)" />
          <stop offset="100%" stopColor="var(--accent-mint-ring-lo)" />
        </linearGradient>

        <linearGradient id={`${uid}-gold`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="var(--accent-gold-ring-hi)" />
          <stop offset="100%" stopColor="var(--accent-gold-ring-lo)" />
        </linearGradient>

        <linearGradient id={`${uid}-umb`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="var(--salo-umbrella-hi)" />
          <stop offset="100%" stopColor="var(--salo-umbrella-lo)" />
        </linearGradient>
      </defs>

      {/* Soft luminescent mood halo */}
      <circle cx="70" cy="76" r="56" fill={`url(#${uid}-aura)`} />

      {/* Ground shadow */}
      <ellipse cx="70" cy="122" rx="34" ry="7" fill="var(--salo-shadow)" />

      {/* Hop + breathe container */}
      <g key={hopSeq} className={hopSeq > 0 ? "salo-hop" : undefined}>
        <g className="salo-breathe">
          {/* Fluffy Curled Tail (behind body) */}
          <g className="salo-tail">
            <path
              d="M96 98 C118 96, 128 76, 118 62 C110 51, 98 59, 102 72 C104 79, 98 84, 92 86 Z"
              fill={`url(#${uid}-fur)`}
              stroke="var(--salo-fur-lo)"
              strokeWidth="1.2"
            />
            <path
              d="M118 62 C112 54, 104 57, 103 66 C108 66, 114 68, 118 62 Z"
              fill="var(--salo-belly)"
              opacity="0.88"
            />
          </g>

          {/* Left Expressive Ear (twitches gently) */}
          <g className="salo-ear-left">
            <path
              d="M42 52 C34 32, 39 20, 50 24 C57 27, 61 37, 60 46 Z"
              fill={`url(#${uid}-fur)`}
              stroke="var(--salo-fur-lo)"
              strokeWidth="1.2"
            />
            <path
              d="M45 46 C41 35, 43 27, 49 29 C53 31, 55 37, 55 43 Z"
              fill="var(--salo-ear-inner)"
              opacity="0.78"
            />
          </g>

          {/* Right Expressive Ear */}
          <g>
            <path
              d="M98 52 C106 32, 101 20, 90 24 C83 27, 79 37, 80 46 Z"
              fill={`url(#${uid}-fur)`}
              stroke="var(--salo-fur-lo)"
              strokeWidth="1.2"
            />
            <path
              d="M95 46 C99 35, 97 27, 91 29 C87 31, 85 37, 85 43 Z"
              fill="var(--salo-ear-inner)"
              opacity="0.78"
            />
          </g>

          {/* Head Crown Sprout / Golden Star */}
          {!showUmbrella && (
            <g>
              <path
                d="M70 40 C70 31, 75 24, 83 24 C82 32, 76 38, 70 40 Z"
                fill={`url(#${uid}-leaf)`}
              />
              {streakCount >= 3 && (
                <path
                  d="M70 40 C69 32, 64 26, 57 27 C58 34, 63 39, 70 40 Z"
                  fill={`url(#${uid}-gold)`}
                />
              )}
              {showCrown && (
                <path
                  d="M70 12 L72 17.2 L77.4 19 L72 20.8 L70 26 L68 20.8 L62.6 19 L68 17.2 Z"
                  fill={`url(#${uid}-gold)`}
                />
              )}
            </g>
          )}

          {/* Plump Sculpted Fox-Spirit Body */}
          <path
            d="M70 38 C93 38, 108 55, 108 82 C108 106, 94 118, 70 118 C46 118, 32 106, 32 82 C32 55, 47 38, 70 38 Z"
            fill={`url(#${uid}-fur)`}
            stroke="var(--salo-fur-lo)"
            strokeWidth="1.2"
          />

          {/* Soft Cream Belly Patch */}
          <ellipse cx="70" cy="96" rx="23" ry="18" fill="var(--salo-belly)" opacity="0.78" />

          {/* Subtle Specular Porcelain Forehead Sheen */}
          <ellipse
            cx="54"
            cy="52"
            rx="10"
            ry="4.5"
            transform="rotate(-20 54 52)"
            fill="var(--salo-belly)"
            opacity="0.62"
          />

          {/* Cozy Knitted Scarf (unlocked cosmetic) */}
          {showScarf && (
            <g>
              <path
                d="M40 82 C52 91, 88 91, 100 82 C101 88, 97 94, 90 95 C77 98, 63 98, 50 95 C43 94, 39 88, 40 82 Z"
                fill={`url(#${uid}-scarf)`}
              />
              <path
                d="M84 91 L93 108 C90 111, 84 111, 81 108 L77 93 Z"
                fill={`url(#${uid}-scarf)`}
              />
              <path
                d="M49 88 C62 93, 78 93, 91 88"
                stroke="var(--salo-fur-hi)"
                strokeOpacity="0.38"
                strokeWidth="1.6"
                strokeDasharray="3 3"
                strokeLinecap="round"
              />
            </g>
          )}

          {/* Rosy Cheeks */}
          <ellipse
            cx="47"
            cy="77"
            rx="6.2"
            ry="3.4"
            fill="var(--salo-cheek)"
            opacity={isHappy ? 0.72 : 0.45}
          />
          <ellipse
            cx="93"
            cy="77"
            rx="6.2"
            ry="3.4"
            fill="var(--salo-cheek)"
            opacity={isHappy ? 0.72 : 0.45}
          />

          {/* Soulful Layered Eyes */}
          {isHappy ? (
            <g stroke="var(--salo-eye)" strokeWidth="3.2" strokeLinecap="round" fill="none">
              <path d="M51 70 C54 65, 59.5 65, 62 70" />
              <path d="M78 70 C80.5 65, 86 65, 89 70" />
            </g>
          ) : (
            <g className="salo-blink">
              {/* Left Eye */}
              <ellipse cx="56.5" cy="69" rx="5.3" ry={isTight ? 4.8 : 6.1} fill="var(--salo-eye)" />
              <ellipse cx="56.5" cy="72" rx="3.4" ry="1.8" fill="var(--salo-eye-iris)" opacity="0.65" />
              <circle cx="54.6" cy="66.8" r="2.1" fill="var(--salo-belly)" />
              <circle cx="58.4" cy="71.2" r="0.95" fill="var(--salo-belly)" opacity="0.85" />

              {/* Right Eye */}
              <ellipse cx="83.5" cy="69" rx="5.3" ry={isTight ? 4.8 : 6.1} fill="var(--salo-eye)" />
              <ellipse cx="83.5" cy="72" rx="3.4" ry="1.8" fill="var(--salo-eye-iris)" opacity="0.65" />
              <circle cx="81.6" cy="66.8" r="2.1" fill="var(--salo-belly)" />
              <circle cx="85.4" cy="71.2" r="0.95" fill="var(--salo-belly)" opacity="0.85" />

              {isTight && (
                <g stroke="var(--salo-eye)" strokeWidth="2" strokeLinecap="round" opacity="0.5">
                  <path d="M50 61 L60 62.8" />
                  <path d="M90 61 L80 62.8" />
                </g>
              )}
            </g>
          )}

          {/* Tiny Round Gold Spectacles (unlocked cosmetic) */}
          {showGlasses && (
            <g stroke="var(--salo-glasses)" strokeWidth="1.9" fill="none">
              <circle cx="56.5" cy="69" r="9.2" />
              <circle cx="83.5" cy="69" r="9.2" />
              <path d="M65.7 69 H74.3" />
            </g>
          )}

          {/* Cute Little Fox/Cat Nose & Mouth */}
          <ellipse cx="70" cy="74.5" rx="2.1" ry="1.4" fill="var(--salo-eye)" />
          {isAlert ? (
            <ellipse
              cx="70"
              cy="80.5"
              rx="2.8"
              ry="3.2"
              fill="none"
              stroke="var(--salo-eye)"
              strokeWidth="2.1"
            />
          ) : isTight ? (
            <path
              d="M66.5 79.5 Q70 81 73.5 79.5"
              stroke="var(--salo-eye)"
              strokeWidth="2.1"
              strokeLinecap="round"
              fill="none"
            />
          ) : (
            <path
              d="M64.5 78 C66.2 81.2, 69 81, 70 78.6 C71 81, 73.8 81.2, 75.5 78"
              stroke="var(--salo-eye)"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          )}

          {/* Cozy Front Paws Holding Glowing Sanctuary Lantern Orb */}
          <circle cx="70" cy="100" r="9" fill="var(--accent-gold)" opacity="0.22" className="glow-pulse" />
          <circle cx="70" cy="100" r="5.2" fill={`url(#${uid}-gold)`} />
          <circle cx="68.5" cy="98.5" r="1.6" fill="var(--salo-belly)" opacity="0.85" />
          <ellipse cx="59.5" cy="99" rx="6" ry="4.5" fill={`url(#${uid}-fur)`} stroke="var(--salo-fur-lo)" strokeWidth="1" />
          <ellipse cx="80.5" cy="99" rx="6" ry="4.5" fill={`url(#${uid}-fur)`} stroke="var(--salo-fur-lo)" strokeWidth="1" />

          {/* Cozy Golden Umbrella (opens automatically when over budget) */}
          {showUmbrella && (
            <g>
              <path
                d="M93 96 L99 36"
                stroke="var(--salo-fur-lo)"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <path
                d="M52 38 C58 14, 114 14, 122 38 C113 33, 102 34, 96 38 C88 33, 76 33, 70 38 C63 34, 56 35, 52 38 Z"
                fill={`url(#${uid}-umb)`}
              />
              <path d="M87 19 L87 14" stroke="var(--salo-umbrella-hi)" strokeWidth="2.4" strokeLinecap="round" />
            </g>
          )}
        </g>
      </g>
    </svg>
  );

  if (!interactive) {
    return <div className={`inline-flex shrink-0 items-center justify-center ${className}`}>{svg}</div>;
  }

  return (
    <button
      type="button"
      onClick={handleTap}
      aria-label="Tap Salo for a budget whisper"
      title="Tap Salo"
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint ${className}`}
    >
      {svg}
    </button>
  );
}
