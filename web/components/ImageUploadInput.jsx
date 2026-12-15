"use client";

import { useState } from "react";
import { UploadSimple, CheckCircle, Spinner, Images, Trash, X, MagnifyingGlassPlus } from "@phosphor-icons/react";
import { adminUploadImage, getResolvedImageUrl } from "@/lib/api";
import MediaGalleryModal from "@/components/MediaGalleryModal";
import ImageZoomModal from "@/components/ImageZoomModal";

export default function ImageUploadInput({
  label = "Image",
  value = "",
  onChange,
  onRemove,
  recommendedSize = "",
  placeholder = "",
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadStats, setUploadStats] = useState(null);
  const [error, setError] = useState("");
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setError("");
    setUploadStats(null);

    const res = await adminUploadImage(file);
    setUploading(false);

    if (res?.success && res.url) {
      onChange(res.url);
      setUploadStats({
        originalSizeKb: res.originalSizeKb,
        optimizedSizeKb: res.optimizedSizeKb,
        savedPercent: res.savedPercent,
        storage: res.storage,
      });
    } else {
      setError(res?.message || "Upload failed. Please try again.");
    }
  };

  const handleClearImage = () => {
    if (onRemove) {
      onRemove();
    } else {
      onChange("");
    }
    setUploadStats(null);
    setError("");
  };

  return (
    <div className="space-y-1.5 font-sans">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-semibold text-gray-700">{label}</label>
        {recommendedSize && (
          <span className="text-[10px] font-bold text-plum bg-plum/10 px-2 py-0.5 rounded border border-plum/20">
            📐 Rec. Size: {recommendedSize}
          </span>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {/* Direct File Input Button */}
          <label className="flex items-center gap-1.5 px-3 py-2 bg-plum/10 text-plum hover:bg-plum/20 rounded-lg text-xs font-bold cursor-pointer transition-colors shrink-0">
            {uploading ? (
              <>
                <Spinner size={16} className="animate-spin" />
                <span>Compressing & Uploading...</span>
              </>
            ) : (
              <>
                <UploadSimple size={16} />
                <span>Upload & Optimize File</span>
              </>
            )}
            <input
              type="file"
              accept="image/*"
              disabled={uploading}
              onChange={handleFileChange}
              className="hidden"
            />
          </label>

          {/* Use Gallery Button (Opens 80% Modal with R2 Gallery & Recycle Bin) */}
          <button
            type="button"
            onClick={() => setGalleryOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-purple-50 text-plum hover:bg-purple-100 border border-purple-200 rounded-lg text-xs font-bold cursor-pointer transition-colors shrink-0"
            title="Select from existing Cloudflare R2 Gallery or Recycle Bin"
          >
            <Images size={16} weight="bold" />
            <span>Use Gallery</span>
          </button>

          <span className="text-[11px] text-gray-400 font-medium">OR paste URL</span>

          {value && (
            <button
              type="button"
              onClick={handleClearImage}
              className="ml-auto flex items-center gap-1 px-2.5 py-1.5 text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg text-xs font-bold cursor-pointer transition-colors"
              title="Delete this image"
            >
              <Trash size={14} />
              <span>Delete</span>
            </button>
          )}
        </div>

        {/* Text Input for URL preview */}
        <div className="relative">
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={
              placeholder ||
              (recommendedSize
                ? `e.g. ${recommendedSize} image URL or upload above`
                : "https://... or click Upload button above")
            }
            className="w-full h-9 pl-3 pr-8 text-xs border border-gray-300 rounded-lg focus:outline-none focus:border-plum font-mono"
          />
          {value && (
            <button
              type="button"
              onClick={handleClearImage}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-red-600 cursor-pointer p-0.5"
              title="Clear Image"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Optimization Stats Badge */}
        {uploadStats && (
          <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between text-[11px] font-bold text-emerald-800">
            <div className="flex items-center gap-1.5">
              <CheckCircle size={14} className="text-emerald-600 shrink-0" />
              <span>
                R2 WebP Optimized: {uploadStats.originalSizeKb} KB → {uploadStats.optimizedSizeKb} KB ({uploadStats.savedPercent}% smaller)
              </span>
            </div>
            <span className="text-[10px] uppercase tracking-wider text-emerald-600 bg-white px-1.5 py-0.5 rounded border border-emerald-200">
              {uploadStats.storage}
            </span>
          </div>
        )}

        {error && (
          <div className="text-[11px] font-bold text-red-600 bg-red-50 p-2 rounded-lg border border-red-200">
            {error}
          </div>
        )}

        {/* Image Preview with Zoom & Delete Option */}
        {value && (
          <div className="flex items-center justify-between gap-3 p-2 bg-gray-50 border border-gray-200 rounded-lg">
            <div className="flex items-center gap-3 overflow-hidden">
              <button
                type="button"
                onClick={() => setZoomOpen(true)}
                className="relative w-12 h-12 rounded bg-white border border-gray-200 shrink-0 overflow-hidden group cursor-zoom-in"
                title="Click to zoom image"
              >
                <img
                  src={getResolvedImageUrl(value)}
                  alt="Preview"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.target.style.display = "none";
                  }}
                />
                <span className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                  <MagnifyingGlassPlus size={14} weight="bold" />
                </span>
              </button>
              <div className="truncate text-[11px]">
                <span className="font-semibold text-gray-700 block">Current Image URL:</span>
                <span className="text-gray-500 font-mono truncate block">{value}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClearImage}
              className="px-2.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg text-xs font-bold flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
              title="Delete / Remove this image"
            >
              <Trash size={14} />
              <span>Remove</span>
            </button>
          </div>
        )}
      </div>

      {/* 80% Screen Media Gallery & Recycle Bin Modal */}
      <MediaGalleryModal
        open={galleryOpen}
        onClose={() => setGalleryOpen(false)}
        currentUrl={value ? getResolvedImageUrl(value) : ""}
        onSelectImage={(selectedUrl) => {
          onChange(selectedUrl);
          setError("");
          setUploadStats(null);
        }}
      />

      {/* Preview Zoom Popup */}
      <ImageZoomModal
        open={zoomOpen}
        onClose={() => setZoomOpen(false)}
        image={value ? getResolvedImageUrl(value) : null}
        title={label}
      />
    </div>
  );
}

