import multer from "multer";
import {
  optimizeAndUploadImage,
  testR2Connection,
  listMediaLibrary,
  moveMediaToTrash,
  restoreMediaFromTrash,
  deleteMediaPermanently,
} from "../services/r2UploadService.js";

// Multer memory storage (buffer held in memory for Sharp processing)
const storage = multer.memoryStorage();

const rawUpload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error("Only image files (JPEG, PNG, WebP, GIF) are allowed."));
    }
  },
}).single("image");

export function uploadMiddleware(req, res, next) {
  rawUpload(req, res, (err) => {
    if (err) {
      console.error("Multer upload error:", err);
      return res.status(400).json({ success: false, message: err.message || "Invalid image upload" });
    }
    next();
  });
}

// POST /api/admin/upload
export async function uploadImage(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: "No image file provided" });
    }

    const result = await optimizeAndUploadImage(req.file.buffer, req.file.originalname);

    const orig = result.originalSizeKb || 1;
    const opt = result.optimizedSizeKb || 1;
    const savedPercent = Math.max(0, Math.round(((orig - opt) / orig) * 100));

    res.json({
      success: true,
      message: "Image uploaded and optimized successfully",
      url: result.url,
      originalSizeKb: result.originalSizeKb,
      optimizedSizeKb: result.optimizedSizeKb,
      savedPercent,
      storage: result.storage,
    });
  } catch (err) {
    const isClientError = err.message?.includes("unsupported image format") || err.message?.includes("Input buffer");
    if (!isClientError) {
      console.error("Error in uploadImage controller:", err);
    }
    const statusCode = isClientError ? 400 : 500;
    res.status(statusCode).json({
      success: false,
      message: isClientError
        ? "The uploaded file is not a valid or supported image format (JPEG, PNG, WebP, GIF)."
        : (err.message || "Failed to process and upload image"),
    });
  }
}

// GET /api/admin/upload/status
export async function checkUploadStatus(req, res) {
  try {
    const status = await testR2Connection();
    res.json({
      success: status.ok,
      ...status,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
}

// GET /api/admin/upload/gallery
export async function getMediaGallery(req, res) {
  try {
    const data = await listMediaLibrary();
    res.json({
      success: true,
      gallery: data.gallery,
      recycleBin: data.recycleBin,
    });
  } catch (err) {
    console.error("Error fetching media gallery:", err);
    res.status(500).json({
      success: false,
      message: err.message || "Failed to load media gallery",
    });
  }
}

// POST /api/admin/upload/trash
export async function trashMediaItem(req, res) {
  try {
    const { key, url } = req.body || {};
    const target = key || url;
    if (!target) {
      return res.status(400).json({ success: false, message: "Media key or URL is required" });
    }
    const result = await moveMediaToTrash(target);
    res.json({
      success: true,
      message: "Image moved to Recycle Bin",
      ...result,
    });
  } catch (err) {
    console.error("Error moving image to recycle bin:", err);
    res.status(400).json({
      success: false,
      message: err.message || "Failed to move image to Recycle Bin",
    });
  }
}

// POST /api/admin/upload/restore
export async function restoreMediaItem(req, res) {
  try {
    const { key, url } = req.body || {};
    const target = key || url;
    if (!target) {
      return res.status(400).json({ success: false, message: "Recycle bin media key or URL is required" });
    }
    const result = await restoreMediaFromTrash(target);
    res.json({
      success: true,
      message: "Image restored to Gallery",
      ...result,
    });
  } catch (err) {
    console.error("Error restoring image from recycle bin:", err);
    res.status(400).json({
      success: false,
      message: err.message || "Failed to restore image",
    });
  }
}

// DELETE | POST /api/admin/upload/permanent
export async function removeMediaPermanently(req, res) {
  try {
    const { key, url } = req.body || {};
    const target = key || url || req.query?.key;
    if (!target) {
      return res.status(400).json({ success: false, message: "Media key or URL is required" });
    }
    const result = await deleteMediaPermanently(target);
    res.json({
      success: true,
      message: "Image permanently removed from Cloudflare R2",
      ...result,
    });
  } catch (err) {
    console.error("Error permanently removing image:", err);
    res.status(500).json({
      success: false,
      message: err.message || "Failed to permanently delete image from R2",
    });
  }
}


