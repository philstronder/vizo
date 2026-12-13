"use client";

import { Camera, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useRef, useState } from "react";
import { fileToCompressedDataUrl } from "@/lib/image";
import { useI18n } from "@/i18n/I18nProvider";

function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function PhotoUploader({
  photos,
  onChange,
  max = 5,
}: {
  photos: string[];
  onChange: (photos: string[]) => void;
  max?: number;
}) {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setProcessing(true);
    try {
      const accepted = Array.from(files).slice(0, max - photos.length);
      const dataUrls = await Promise.all(accepted.map((f) => fileToCompressedDataUrl(f)));
      onChange([...photos, ...dataUrls]);
    } catch {
      // an unreadable file (corrupt/unsupported) — skip it silently
    } finally {
      setProcessing(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function endDrag() {
    setDragIndex(null);
    setOverIndex(null);
  }

  const arrowClass =
    "absolute bottom-1 flex h-5 w-5 items-center justify-center rounded-full bg-ink/70 text-cream hover:bg-ink";

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        {photos.map((src, i) => (
          <div
            key={`${i}-${src.slice(-16)}`}
            draggable={photos.length > 1}
            onDragStart={(e) => {
              setDragIndex(i);
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(e) => {
              if (dragIndex === null) return;
              e.preventDefault();
              if (overIndex !== i) setOverIndex(i);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragIndex !== null && dragIndex !== i) onChange(move(photos, dragIndex, i));
              endDrag();
            }}
            onDragEnd={endDrag}
            className={`relative h-20 w-20 overflow-hidden rounded-lg border bg-cream-100 ${
              photos.length > 1 ? "cursor-grab active:cursor-grabbing" : ""
            } ${dragIndex === i ? "opacity-40" : ""} ${
              overIndex === i && dragIndex !== i ? "border-2 border-brand-500" : "border-line-strong"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={t.photos.alt(i + 1)}
              draggable={false}
              className="h-full w-full object-cover"
            />
            {i === 0 && photos.length > 1 && (
              <span className="absolute left-1 top-1 rounded bg-brand-500 px-1 py-0.5 text-[9px] font-semibold uppercase leading-none text-white">
                {t.photos.cover}
              </span>
            )}
            <button
              type="button"
              onClick={() => onChange(photos.filter((_, idx) => idx !== i))}
              className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-ink/80 text-cream shadow hover:bg-ink"
              aria-label={t.photos.remove}
            >
              <X size={14} />
            </button>
            {i > 0 && (
              <button
                type="button"
                onClick={() => onChange(move(photos, i, i - 1))}
                className={`${arrowClass} left-1`}
                aria-label={t.photos.moveLeft}
              >
                <ChevronLeft size={14} />
              </button>
            )}
            {i < photos.length - 1 && (
              <button
                type="button"
                onClick={() => onChange(move(photos, i, i + 1))}
                className={`${arrowClass} right-1`}
                aria-label={t.photos.moveRight}
              >
                <ChevronRight size={14} />
              </button>
            )}
          </div>
        ))}
        {photos.length < max && (
          <button
            type="button"
            disabled={processing}
            onClick={() => inputRef.current?.click()}
            className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-line-strong text-ink-400 hover:border-brand-500 hover:text-brand-600 disabled:opacity-50"
          >
            <Camera size={18} />
            <span className="text-[10px] font-medium">{processing ? t.photos.adding : t.photos.add}</span>
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />
      <p className="mt-2 text-xs text-ink-400">
        {t.photos.count(photos.length, max)}
        {photos.length > 1 && ` · ${t.photos.reorderHint}`}
      </p>
    </div>
  );
}
