"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { MagnifyingGlassPlus } from "@phosphor-icons/react";
import { normalizeImageUrl } from "@/lib/api";
import { useCart } from "@/store/cart";
import ImageZoomModal from "@/components/ImageZoomModal";

export default function ProductGallery({ images = [], name, productId }) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const currentImgUrl = normalizeImageUrl(images[selectedIdx] || images[0]);
  const [mainImgSrc, setMainImgSrc] = useState(currentImgUrl);
  const setSelectedProductImage = useCart((s) => s.setSelectedProductImage);

  useEffect(() => {
    const resolved = normalizeImageUrl(images[selectedIdx] || images[0]);
    setMainImgSrc(resolved);
    if (productId && resolved) {
      setSelectedProductImage(productId, resolved);
    }
  }, [images, selectedIdx, productId, setSelectedProductImage]);

  if (!images.length) return null;

  return (
    <>
      <div className="flex flex-col-reverse lg:flex-row gap-3 lg:gap-4">
        {/* Thumbnails (Desktop: Vertical strip, Mobile: Horizontal strip) */}
        <div className="flex lg:flex-col gap-2 overflow-x-auto no-scrollbar lg:overflow-visible">
          {images.map((img, idx) => {
            const thumbUrl = normalizeImageUrl(img);
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                aria-label={`View image ${idx + 1}`}
                className={`relative w-16 sm:w-20 aspect-[3/4] rounded-[5px] overflow-hidden shrink-0 transition-all cursor-pointer ${
                  selectedIdx === idx
                    ? "ring-2 ring-plum shadow-xs"
                    : "opacity-60 hover:opacity-100"
                }`}
              >
                <Image
                  src={thumbUrl}
                  alt={typeof img === "object" ? (img.alt || `${name} thumbnail ${idx + 1}`) : `${name} thumbnail ${idx + 1}`}
                  fill
                  loading="lazy"
                  sizes="80px"
                  className="object-cover"
                />
              </button>
            );
          })}
        </div>

        {/* Main Feature Image with Click-to-Zoom Popup */}
        <div
          onClick={() => setZoomOpen(true)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setZoomOpen(true);
            }
          }}
          aria-label={`Zoom ${name} image`}
          className="relative w-full aspect-[3/4] rounded-[5px] overflow-hidden bg-gray-50 shadow-md group cursor-zoom-in"
        >
          <Image
            src={mainImgSrc || "/logo.png"}
            alt={typeof images[selectedIdx] === "object" ? (images[selectedIdx]?.alt || name) : name}
            fill
            priority
            fetchPriority="high"
            sizes="(max-width: 1023px) 100vw, 550px"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            onError={() => setMainImgSrc("/logo.png")}
          />

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setZoomOpen(true);
            }}
            aria-label="Zoom image"
            className="absolute bottom-3 right-3 z-10 px-2.5 py-1.5 rounded-full bg-white/90 hover:bg-white text-gray-800 shadow-sm text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all"
          >
            <MagnifyingGlassPlus size={14} weight="bold" className="text-plum" />
            <span className="hidden sm:inline">Zoom</span>
          </button>

          {/* Dots indicator for mobile */}
          {images.length > 1 && (
            <div className="lg:hidden absolute bottom-3 left-0 right-0 flex justify-center gap-1.5 z-10 pointer-events-none">
              {images.map((_, idx) => (
                <span
                  key={idx}
                  className={`h-1.5 rounded-full transition-all ${
                    selectedIdx === idx ? "w-5 bg-plum" : "w-1.5 bg-white/80"
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Product Image Zoom Lightbox Modal */}
      <ImageZoomModal
        open={zoomOpen}
        onClose={() => setZoomOpen(false)}
        images={images}
        initialIndex={selectedIdx}
        title={name}
      />
    </>
  );
}
