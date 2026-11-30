"use client";

import type { ReactElement } from "react";
import { useI18n } from "@/i18n/I18nProvider";
import { localeLabels, locales, type Locale } from "@/i18n/config";
import { cn } from "@/lib/cn";

// Inline SVG rather than emoji: Windows does not render flag emoji.
function BrazilFlag() {
  return (
    <svg viewBox="0 0 20 14" className="h-3.5 w-5 shrink-0 rounded-[2px]" aria-hidden="true">
      <rect width="20" height="14" fill="#009C3B" />
      <path d="M10 1.6 18.2 7 10 12.4 1.8 7Z" fill="#FFDF00" />
      <circle cx="10" cy="7" r="3.1" fill="#002776" />
      <path d="M7 6.4c2-.6 4.1-.3 5.9.8" stroke="#fff" strokeWidth=".6" fill="none" />
    </svg>
  );
}

function UsFlag() {
  return (
    <svg viewBox="0 0 19 10" className="h-3.5 w-5 shrink-0 rounded-[2px]" preserveAspectRatio="none" aria-hidden="true">
      <rect width="19" height="10" fill="#B22234" />
      {[1, 3, 5, 7, 9, 11].map((i) => (
        <rect key={i} y={(i * 10) / 13} width="19" height={10 / 13} fill="#fff" />
      ))}
      <rect width="7.6" height={(7 * 10) / 13} fill="#3C3B6E" />
    </svg>
  );
}

const flags: Record<Locale, () => ReactElement> = {
  "pt-BR": BrazilFlag,
  "en-US": UsFlag,
};

export function LanguageSwitcher({ className }: { className?: string }) {
  const { locale, setLocale, t } = useI18n();

  return (
    <div
      role="radiogroup"
      aria-label={t.common.language}
      className={cn("inline-flex rounded-full border border-line-strong bg-paper p-0.5", className)}
    >
      {locales.map((l) => {
        const Flag = flags[l];
        const active = l === locale;
        return (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={active}
            lang={l}
            onClick={() => !active && setLocale(l)}
            className={cn(
              "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand/60",
              active ? "bg-ink text-cream" : "text-ink-600 hover:bg-cream-100",
            )}
          >
            <Flag />
            {localeLabels[l]}
          </button>
        );
      })}
    </div>
  );
}
