"use client";

import { useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Images,
  Trash,
  ArrowCounterClockwise,
  MagnifyingGlass,
  ArrowsClockwise,
  Check,
  MagnifyingGlassPlus,
  Spinner,
  WarningCircle,
} from "@phosphor-icons/react";
import {
  adminGetMediaGallery,
  adminMoveMediaToTrash,
  adminRestoreMediaFromTrash,
  adminDeleteMediaPermanently,
} from "@/lib/api";
import ImageZoomModal from "@/components/ImageZoomModal";

/**
 * 80%-screen Media Gallery & Recycle Bin Modal:
 * - Tab 1: Active R2/Local Gallery (click thumbnail to zoom popup, Use Image to select, Delete to move to Recycle Bin)
 * - Tab 2: Recycle Bin (click to zoom, Restore to Gallery, or Remove Permanently from Cloudflare R2)
 */
export default function MediaGalleryModal({
  open,
  onClose,
  onSelectImage,
  currentUrl = "",
}) {
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState("gallery"); // "gallery" | "recycle"
  const [gallery, setGallery] = useState([]);
  const [recycleBin, setRecycleBin] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusMsg, setStatusMsg] = useState({ type: "", text: "" });
  const [zoomItem, setZoomItem] = useState(null);
  const [confirmPermanentItem, setConfirmPermanentItem] = useState(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const fetchMedia = useCallback(async () => {
    setLoading(true);
    setStatusMsg({ type: "", text: "" });
    const res = await adminGetMediaGallery();
    setLoading(false);
    if (res?.success) {
      setGallery(Array.isArray(res.gallery) ? res.gallery : []);
      setRecycleBin(Array.isArray(res.recycleBin) ? res.recycleBin : []);
    } else {
      setStatusMsg({
        type: "error",
        text: res?.message || "Failed to load media gallery from server.",
      });
    }
  }, []);

  useEffect(() => {
    if (open) {
      setActiveTab("gallery");
      setSearchQuery("");
      setConfirmPermanentItem(null);
      fetchMedia();
    }
  }, [open, fetchMedia]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !zoomItem && !confirmPermanentItem) {
        onClose?.();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, zoomItem, confirmPermanentItem, onClose]);

  const handleMoveToTrash = async (item) => {
    setBusyKey(item.key);
    setStatusMsg({ type: "", text: "" });
    const res = await adminMoveMediaToTrash(item.key || item.url);
    setBusyKey("");
    if (res?.success) {
      setStatusMsg({ type: "success", text: `Moved "${item.filename}" to Recycle Bin.` });
      await fetchMedia();
    } else {
      setStatusMsg({ type: "error", text: res?.message || "Failed to move image to Recycle Bin." });
    }
  };

  const handleRestore = async (item) => {
    setBusyKey(item.key);
    setStatusMsg({ type: "", text: "" });
    const res = await adminRestoreMediaFromTrash(item.key || item.url);
    setBusyKey("");
    if (res?.success) {
      setStatusMsg({ type: "success", text: `Restored "${item.filename}" back to Gallery.` });
      await fetchMedia();
    } else {
      setStatusMsg({ type: "error", text: res?.message || "Failed to restore image." });
    }
  };

  const handleDeletePermanently = async (item) => {
    setBusyKey(item.key);
    setConfirmPermanentItem(null);
    setStatusMsg({ type: "", text: "" });
    const res = await adminDeleteMediaPermanently(item.key || item.url);
    setBusyKey("");
    if (res?.success) {
      setStatusMsg({
        type: "success",
        text: `Permanently removed "${item.filename}" from Cloudflare R2.`,
      });
      await fetchMedia();
    } else {
      setStatusMsg({
        type: "error",
        text: res?.message || "Failed to permanently delete image from R2.",
      });
    }
  };

  if (!mounted || !open) return null;

  const listToDisplay = activeTab === "gallery" ? gallery : recycleBin;
  const filteredList = searchQuery.trim()
    ? listToDisplay.filter((item) =>
        (item.filename || item.key || "").toLowerCase().includes(searchQuery.trim().toLowerCase())
      )
    : listToDisplay;

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-[110] bg-black/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 animate-fade-in"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose?.();
        }}
        role="dialog"
        aria-modal="true"
        aria-label="Media Gallery & Recycle Bin"
      >
        <div className="bg-white w-[94vw] sm:w-[86vw] lg:w-[80vw] h-[82vh] sm:h-[80vh] rounded-2xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden animate-modal-pop font-sans">
          {/* Header */}
          <div className="px-4 sm:px-6 py-4 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gray-50/70 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-plum/10 text-plum flex items-center justify-center shrink-0">
                <Images size={22} weight="bold" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-black text-gray-900">
                  Cloudflare R2 Media Gallery
                </h3>
                <p className="text-xs text-gray-500">
                  Click any image to zoom preview, select to use, or manage deleted files in Recycle Bin
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                type="button"
                onClick={fetchMedia}
                disabled={loading}
                className="px-3 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-100 text-xs font-bold text-gray-700 flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
                title="Refresh media list"
              >
                <ArrowsClockwise size={15} className={loading ? "animate-spin" : ""} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-gray-500 hover:text-gray-800 hover:bg-gray-200/70 cursor-pointer transition-colors"
                aria-label="Close Gallery Modal"
              >
                <X size={20} weight="bold" />
              </button>
            </div>
          </div>

          {/* Sub-header Tabs & Search */}
          <div className="px-4 sm:px-6 py-3 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white shrink-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("gallery")}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer transition-all ${
                  activeTab === "gallery"
                    ? "bg-plum text-white shadow-xs"
                    : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                }`}
              >
                <Images size={16} weight="bold" />
                <span>All Gallery Images</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                    activeTab === "gallery" ? "bg-white/20 text-white" : "bg-white text-gray-700"
                  }`}
                >
                  {gallery.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("recycle")}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer transition-all ${
                  activeTab === "recycle"
                    ? "bg-red-600 text-white shadow-xs"
                    : "bg-red-50 text-red-700 hover:bg-red-100 border border-red-200"
                }`}
              >
                <Trash size={16} weight="bold" />
                <span>Recycle Bin</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                    activeTab === "recycle" ? "bg-white/20 text-white" : "bg-white text-red-700"
                  }`}
                >
                  {recycleBin.length}
                </span>
              </button>
            </div>

            <div className="relative w-full sm:w-64">
              <MagnifyingGlass
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search filename..."
                className="w-full h-9 pl-9 pr-3 text-xs border border-gray-300 rounded-xl focus:outline-none focus:border-plum bg-gray-50/70"
              />
            </div>
          </div>

          {/* Feedback Banner */}
          {statusMsg.text && (
            <div
              className={`mx-4 sm:mx-6 mt-3 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between border shrink-0 ${
                statusMsg.type === "error"
                  ? "bg-red-50 border-red-200 text-red-800"
                  : "bg-emerald-50 border-emerald-200 text-emerald-800"
              }`}
            >
              <span>{statusMsg.text}</span>
              <button
                type="button"
                onClick={() => setStatusMsg({ type: "", text: "" })}
                className="ml-2 hover:opacity-70 cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* Grid Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            {loading ? (
              <div className="h-full flex flex-col items-center justify-center text-gray-500 gap-2">
                <Spinner size={32} className="animate-spin text-plum" />
                <p className="text-xs font-bold uppercase tracking-wider">
                  Loading Cloudflare R2 Media...
                </p>
              </div>
            ) : filteredList.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-gray-500 space-y-2">
                <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center text-gray-400">
                  {activeTab === "gallery" ? <Images size={30} /> : <Trash size={30} />}
                </div>
                <p className="text-sm font-bold text-gray-700">
                  {activeTab === "gallery"
                    ? "No images found in Gallery."
                    : "Recycle Bin is empty."}
                </p>
                <p className="text-xs text-gray-400 max-w-sm">
                  {activeTab === "gallery"
                    ? "Upload images using the Upload button or adjust your search filter."
                    : "Deleted images appear here so you can restore them or permanently erase them from Cloudflare R2."}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
                {filteredList.map((item) => {
                  const isBusy = busyKey === item.key;
                  const isCurrent = currentUrl && item.url === currentUrl;

                  return (
                    <div
                      key={item.key}
                      className={`group rounded-xl border bg-white overflow-hidden flex flex-col shadow-2xs transition-all hover:shadow-md ${
                        isCurrent ? "border-plum ring-2 ring-plum/30" : "border-gray-200"
                      }`}
                    >
                      {/* Thumbnail - Click to zoom as popup */}
                      <div
                        onClick={() => setZoomItem(item)}
                        className="relative aspect-square bg-gray-100 overflow-hidden cursor-zoom-in"
                        title="Click to zoom preview"
                      >
                        <img
                          src={item.url}
                          alt={item.filename}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          onError={(e) => {
                            e.currentTarget.src = "/logo.png";
                          }}
                        />

                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center">
                          <span className="opacity-0 group-hover:opacity-100 transition-opacity px-2.5 py-1 rounded-full bg-black/75 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm">
                            <MagnifyingGlassPlus size={14} />
                            <span>Zoom</span>
                          </span>
                        </div>

                        {isCurrent && (
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-plum text-white text-[10px] font-extrabold shadow-xs">
                            Selected
                          </span>
                        )}

                        <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px] font-bold">
                          {item.sizeKb} KB
                        </span>
                      </div>

                      {/* Info & Actions */}
                      <div className="p-2.5 space-y-2 flex-1 flex flex-col justify-between bg-white">
                        <div>
                          <p
                            className="text-[11px] font-bold text-gray-800 truncate"
                            title={item.filename}
                          >
                            {item.filename}
                          </p>
                          <p className="text-[10px] text-gray-400">
                            {new Date(item.lastModified).toLocaleDateString("en-IN", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })}
                          </p>
                        </div>

                        {activeTab === "gallery" ? (
                          <div className="flex items-center gap-1.5 pt-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                onSelectImage?.(item.url);
                                onClose?.();
                              }}
                              className="flex-1 h-8 px-2 rounded-lg bg-plum hover:bg-plum-900 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                            >
                              <Check size={13} weight="bold" />
                              <span>Use</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleMoveToTrash(item)}
                              className="h-8 px-2.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 text-[11px] font-bold flex items-center justify-center cursor-pointer transition-colors disabled:opacity-50"
                              title="Move to Recycle Bin"
                            >
                              {isBusy ? (
                                <Spinner size={13} className="animate-spin" />
                              ) : (
                                <Trash size={14} weight="bold" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-col gap-1.5 pt-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRestore(item)}
                              className="w-full h-8 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Spinner size={13} className="animate-spin" />
                              ) : (
                                <ArrowCounterClockwise size={13} weight="bold" />
                              )}
                              <span>Restore</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmPermanentItem(item)}
                              className="w-full h-8 px-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                            >
                              <Trash size={13} weight="bold" />
                              <span>Remove Permanently</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Permanent R2 Delete Confirmation Popup */}
      {confirmPermanentItem && (
        <div
          className="fixed inset-0 z-[125] bg-black/60 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmPermanentItem(null);
          }}
        >
          <div className="bg-white max-w-md w-full rounded-2xl p-6 shadow-2xl border border-gray-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <WarningCircle size={22} weight="fill" />
              </div>
              <div>
                <h4 className="text-base font-black text-gray-900">
                  Remove Permanently from Cloudflare R2?
                </h4>
                <p className="text-xs text-gray-600 mt-1 leading-relaxed">
                  <strong>{confirmPermanentItem.filename}</strong> will be permanently erased from
                  Cloudflare R2 storage and cannot be restored later.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmPermanentItem(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeletePermanently(confirmPermanentItem)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 cursor-pointer shadow-xs"
              >
                Yes, Remove Permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Click-to-Zoom Image Preview Popup */}
      <ImageZoomModal
        open={Boolean(zoomItem)}
        onClose={() => setZoomItem(null)}
        image={zoomItem ? { directUrl: zoomItem.url, filename: zoomItem.filename } : null}
        title={zoomItem?.filename || ""}
        subtitle={zoomItem ? `${zoomItem.sizeKb} KB · ${zoomItem.storage}` : ""}
        actionLabel={activeTab === "gallery" ? "Use This Image" : ""}
        onAction={
          activeTab === "gallery"
            ? (selectedUrl) => {
                onSelectImage?.(selectedUrl);
                setZoomItem(null);
                onClose?.();
              }
            : null
        }
      />
    </>,
    document.body
  );
}
