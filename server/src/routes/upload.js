import { Router } from "express";
import {
  uploadMiddleware,
  uploadImage,
  checkUploadStatus,
  getMediaGallery,
  trashMediaItem,
  restoreMediaItem,
  removeMediaPermanently,
} from "../controllers/uploadController.js";
import { adminAuthMiddleware } from "../middleware/adminAuth.js";

const router = Router();

// GET /api/admin/upload/status (Health & Connectivity check for R2)
router.get("/status", checkUploadStatus);

// Media Gallery & Recycle Bin Routes (Protected by Admin Auth)
router.get("/gallery", adminAuthMiddleware, getMediaGallery);
router.post("/trash", adminAuthMiddleware, trashMediaItem);
router.post("/restore", adminAuthMiddleware, restoreMediaItem);
router.delete("/permanent", adminAuthMiddleware, removeMediaPermanently);
router.post("/permanent", adminAuthMiddleware, removeMediaPermanently);

// POST /api/admin/upload
router.post("/", adminAuthMiddleware, uploadMiddleware, uploadImage);

export default router;


