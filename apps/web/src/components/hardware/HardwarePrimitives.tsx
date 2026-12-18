"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { playSwitchSnap } from "@/lib/toy/soundEngine";

export function GlassCard({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={`bevel-card ${className}`}>{children}</section>;
}

export function HankoStamp({
  children,
  variant = "vaulted",
  className = "",
}: {
  children: ReactNode;
  variant?: "paid" | "overdue" | "expected" | "vaulted" | "gold";
  className?: string;
}) {
  const palette: Record<string, string> = {
    paid: "bg-mint-soft text-mint",
    overdue: "bg-shu-soft text-shu",
    expected: "bg-ai-soft text-ai",
    vaulted: "bg-inset text-ink-secondary",
    gold: "bg-gold-soft text-gold",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] leading-tight font-semibold tracking-[-0.01em] ${palette[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

export function LedPip({
  tone = "ai",
  size = "sm",
  className = "",
}: {
  tone?: "ai" | "shu" | "mint" | "gold" | "hollow";
  size?: "sm" | "md";
  className?: string;
}) {
  const dim = size === "md" ? "h-2.5 w-2.5" : "h-2 w-2";
  const color =
    tone === "shu"
      ? "bg-shu"
      : tone === "mint"
        ? "bg-mint"
        : tone === "gold"
          ? "bg-gold-bright"
          : tone === "hollow"
            ? "border border-ink-muted bg-transparent"
            : "bg-ai";
  return <span aria-hidden="true" className={`inline-block shrink-0 rounded-full ${dim} ${color} ${className}`} />;
}

type ButtonVariant = "primary" | "neutral" | "ai" | "shu" | "mint" | "ghost";
type ButtonSize = "sm" | "md" | "lg";

export function HardwareButton({
  variant = "neutral",
  size = "md",
  silent = false,
  className = "",
  children,
  onClick,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  silent?: boolean;
}) {
  const variantClasses: Record<ButtonVariant, string> = {
    primary: "bevel-btn bevel-btn-primary",
    neutral: "bevel-btn bevel-btn-neutral",
    ai: "bevel-btn bevel-btn-ai",
    shu: "bevel-btn bevel-btn-shu",
    mint: "bevel-btn bevel-btn-mint",
    ghost: "bevel-btn bevel-btn-ghost",
  };
  const sizeClasses: Record<ButtonSize, string> = {
    sm: "min-h-8 px-3.5 text-xs",
    md: "min-h-10 px-4.5 text-sm",
    lg: "min-h-12 px-6 text-[15px]",
  };

  return (
    <button
      type={rest.type ?? "button"}
      onClick={(e) => {
        if (!silent) playSwitchSnap();
        onClick?.(e);
      }}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-45 ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
