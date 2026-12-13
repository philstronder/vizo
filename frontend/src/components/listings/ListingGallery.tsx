"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { isRenderableImageSrc } from "@/lib/image";
import type { ListingCategory } from "@/types";
import { PlaceholderImage } from "./PlaceholderImage";
import { useI18n } from "@/i18n/I18nProvider";

const SWIPE_THRESHOLD = 40;

export function ListingGallery({
  images,
  fallbackSeed,
  category,
}: {
  images: string[];
  fallbackSeed: string;
  category: ListingCategory;
}) {
  const { t } = useI18n();
  const photos = images.filter(isRenderableImageSrc);
  const [index, setIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);

  // No real photos (or just one): keep the single-image presentation.
  if (photos.length <= 1) {
    return (
      <PlaceholderImage
        seed={photos[0] ?? images[0] ?? fallbackSeed}
        category={category}
        className="aspect-[4/3] w-full rounded-2xl"
      />
    );
  }

  const current = Math.min(index, photos.length - 1);
  const go = (to: number) => setIndex((to + photos.length) % photos.length);

  const arrowClass =
    "absolute top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-ink/60 text-cream hover:bg-ink/80";

  return (
    <div>
      <div
        className="relative overflow-hidden rounded-2xl border border-line bg-cream-100"
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null) return;
          const dx = e.changedTouches[0].clientX - touchStartX.current;
          touchStartX.current = null;
          if (dx > SWIPE_THRESHOLD) go(current - 1);
          else if (dx < -SWIPE_THRESHOLD) go(current + 1);
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photos[current]}
          alt={t.photos.alt(current + 1)}
          className="aspect-[4/3] w-full object-cover"
        />
        <button
          type="button"
          onClick={() => go(current - 1)}
          className={cn(arrowClass, "left-3")}
          aria-label={t.photos.previous}
        >
          <ChevronLeft size={20} />
        </button>
        <button
          type="button"
          onClick={() => go(current + 1)}
          className={cn(arrowClass, "right-3")}
          aria-label={t.photos.next}
        >
          <ChevronRight size={20} />
        </button>
        <span className="absolute bottom-3 right-3 rounded-full bg-ink/60 px-2 py-0.5 text-xs font-medium text-cream">
          {current + 1}/{photos.length}
        </span>
      </div>

      <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
        {photos.map((src, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setIndex(i)}
            aria-label={t.photos.alt(i + 1)}
            aria-current={i === current}
            className={cn(
              "h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2",
              i === current ? "border-brand-500" : "border-transparent opacity-70 hover:opacity-100"
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" className="h-full w-full object-cover" />
          </button>
        ))}
      </div>
    </div>
  );
}
