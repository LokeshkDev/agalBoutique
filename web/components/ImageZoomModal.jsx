"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  X,
  CaretLeft,
  CaretRight,
  MagnifyingGlassPlus,
  MagnifyingGlassMinus,
  Check,
} from "@phosphor-icons/react";
import { normalizeImageUrl } from "@/lib/api";

/**
 * Reusable Zoom Image Lightbox Popup:
 * - Supports a single image string/object or an array of images (`images`).
 * - Supports interactive zoom toggle, keyboard Escape / Left / Right arrows.
 * - Optional action button (`onAction` / `actionLabel`) e.g. "Use This Image" from Gallery.
 */
export default function ImageZoomModal({
  open,
  onClose,
  image = null,
  images = null,
  initialIndex = 0,
  title = "",
  subtitle = "",
  actionLabel = "",
  onAction = null,
}) {
  const [mounted, setMounted] = useState(false);
  const [activeIdx, setActiveIdx] = useState(initialIndex);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setActiveIdx(initialIndex);
    setZoomed(false);
  }, [initialIndex, open, image]);

  const rawList = Array.isArray(images) && images.length > 0 ? images : image ? [image] : [];
  const normalizedList = rawList
    .map((item) => {
      if (!item) return null;
      if (typeof item === "string") {
        return { url: normalizeImageUrl(item), label: title };
      }
      return {
        url: item.directUrl || normalizeImageUrl(item.url || item.image || item),
        label: item.alt || item.filename || item.name || title,
      };
    })
    .filter((it) => it && it.url);

  const safeIdx = Math.min(Math.max(0, activeIdx), Math.max(0, normalizedList.length - 1));
  const current = normalizedList[safeIdx];

  useEffect(() => {
    if (!open) return;
    const handleKey = (e) => {
      if (e.key === "Escape") onClose?.();
      if (normalizedList.length > 1) {
        if (e.key === "ArrowRight") {
          setZoomed(false);
          setActiveIdx((prev) => (prev + 1) % normalizedList.length);
        }
        if (e.key === "ArrowLeft") {
          setZoomed(false);
          setActiveIdx((prev) => (prev - 1 + normalizedList.length) % normalizedList.length);
        }
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, normalizedList.length, onClose]);

  if (!mounted || !open || !current) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[130] bg-black/85 backdrop-blur-xs flex flex-col items-center justify-center p-3 sm:p-6 animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title || "Image Zoom Preview"}
    >
      {/* Top Bar */}
      <div className="w-full max-w-5xl flex items-center justify-between gap-3 text-white mb-3 px-1">
        <div className="min-w-0">
          {(title || current.label) && (
            <h3 className="text-sm sm:text-base font-bold truncate">
              {title || current.label}
            </h3>
          )}
          {subtitle && (
            <p className="text-xs text-gray-300 truncate">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onAction && actionLabel && (
            <button
              type="button"
              onClick={() => onAction(current.url)}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-md cursor-pointer transition-colors"
            >
              <Check size={16} weight="bold" />
              <span>{actionLabel}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer transition-colors"
            title={zoomed ? "Reset Zoom" : "Zoom In"}
          >
            {zoomed ? <MagnifyingGlassMinus size={20} /> : <MagnifyingGlassPlus size={20} />}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close zoom preview"
            className="p-2 rounded-xl bg-white/15 hover:bg-red-600 text-white cursor-pointer transition-colors"
            title="Close (Esc)"
          >
            <X size={20} weight="bold" />
          </button>
        </div>
      </div>

      {/* Image Canvas */}
      <div
        className={`relative w-full max-w-5xl flex-1 max-h-[78vh] flex items-center justify-center rounded-2xl bg-black/40 border border-white/10 ${
          zoomed ? "overflow-auto" : "overflow-hidden"
        }`}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose?.();
        }}
      >
        {normalizedList.length > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setZoomed(false);
              setActiveIdx((prev) => (prev - 1 + normalizedList.length) % normalizedList.length);
            }}
            aria-label="Previous image"
            className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center border border-white/20 cursor-pointer transition-colors"
          >
            <CaretLeft size={20} weight="bold" />
          </button>
        )}

        <img
          src={current.url}
          alt={current.label || "Zoomed product view"}
          onClick={() => setZoomed((z) => !z)}
          className={`transition-transform duration-200 select-none ${
            zoomed
              ? "scale-150 cursor-zoom-out max-w-none max-h-[90vh] object-contain"
              : "max-w-full max-h-[76vh] object-contain cursor-zoom-in"
          }`}
          onError={(e) => {
            e.currentTarget.src = "/logo.png";
          }}
        />

        {normalizedList.length > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setZoomed(false);
              setActiveIdx((prev) => (prev + 1) % normalizedList.length);
            }}
            aria-label="Next image"
            className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center border border-white/20 cursor-pointer transition-colors"
          >
            <CaretRight size={20} weight="bold" />
          </button>
        )}
      </div>

      {/* Multi-Image Thumbnails Strip */}
      {normalizedList.length > 1 && (
        <div className="mt-3 flex items-center gap-2 overflow-x-auto max-w-full px-2 py-1">
          {normalizedList.map((imgItem, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setZoomed(false);
                setActiveIdx(idx);
              }}
              className={`relative w-12 h-14 rounded-lg overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                idx === safeIdx
                  ? "border-white scale-105 shadow-md"
                  : "border-transparent opacity-60 hover:opacity-100"
              }`}
            >
              <img
                src={imgItem.url}
                alt={`Thumbnail ${idx + 1}`}
                className="w-full h-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body
  );
}
