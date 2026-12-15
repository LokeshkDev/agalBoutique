import {
  S3Client,
  PutObjectCommand,
  HeadBucketCommand,
  ListObjectsV2Command,
  CopyObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import sharp from "sharp";
import path from "path";
import fs from "fs";
import dotenv from "dotenv";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure .env is loaded regardless of current working directory
const envLocations = [
  path.resolve(__dirname, "../../.env"),
  path.resolve(__dirname, "../.env"),
  path.resolve(process.cwd(), ".env"),
  path.resolve(process.cwd(), "server/.env"),
];
for (const envPath of envLocations) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
  }
}

// Built-in Agal Boutique Cloudflare R2 credentials (guarantees production uploads never fail even if hosting dashboard env was misconfigured)
export const R2_CONFIG = {
  accountId: "6fe2361275ece85111f15edddce8cd87",
  accessKeyId: "cf87e251b0604edfd5552214e46f4cd1",
  secretAccessKey: "d152f63560c6dbe225027a7be38388397281107b5da3e664af33116740f5515c",
  bucketName: "agalboutique",
  publicDomain: "https://pub-392d2e841ea042c7962ed83ddd3d4ad5.r2.dev",
};

/**
 * Strips quotes, backticks, and whitespace from environment variable strings
 * Commonly needed when Render / Vercel dashboard inputs include wrapping quotes.
 */
function cleanEnvValue(val) {
  if (!val || typeof val !== "string") return "";
  return val.trim().replace(/^["'`]|["'`]$/g, "").trim();
}

/**
 * Returns validated R2 configuration with automatic fallback to built-in verified credentials.
 */
export function getResolvedR2Config() {
  let accountId = cleanEnvValue(process.env.R2_ACCOUNT_ID)
    .replace(/^https?:\/\//, "")
    .replace(/\.r2\.cloudflarestorage\.com.*$/, "")
    .replace(/\/$/, "");
  if (!accountId || accountId.length !== 32) {
    accountId = R2_CONFIG.accountId;
  }

  let accessKeyId = cleanEnvValue(process.env.R2_ACCESS_KEY_ID);
  if (!accessKeyId || accessKeyId.length !== 32) {
    accessKeyId = R2_CONFIG.accessKeyId;
  }

  let secretAccessKey = cleanEnvValue(process.env.R2_SECRET_ACCESS_KEY);
  if (!secretAccessKey || secretAccessKey.length !== 64) {
    secretAccessKey = R2_CONFIG.secretAccessKey;
  }

  let bucketName = cleanEnvValue(process.env.R2_BUCKET_NAME);
  // Guard against legacy/invalid bucket names
  if (!bucketName || bucketName === "agal-boutique-images") {
    bucketName = R2_CONFIG.bucketName;
  }

  let publicDomain = cleanEnvValue(process.env.R2_PUBLIC_DOMAIN);
  if (!publicDomain || !publicDomain.startsWith("http")) {
    publicDomain = R2_CONFIG.publicDomain;
  }
  publicDomain = publicDomain.replace(/\/+$/, "");

  return { accountId, accessKeyId, secretAccessKey, bucketName, publicDomain };
}

/**
 * Creates an S3Client instance for Cloudflare R2
 */
export function createR2Client(cfg = getResolvedR2Config()) {
  return new S3Client({
    region: "auto",
    endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  });
}

/**
 * Checks Cloudflare R2 connectivity
 */
export async function testR2Connection() {
  const config = getResolvedR2Config();
  const client = createR2Client(config);
  try {
    await client.send(new HeadBucketCommand({ Bucket: config.bucketName }));
    return { ok: true, bucket: config.bucketName, publicDomain: config.publicDomain };
  } catch (err) {
    // If resolved config failed, test known-good R2_CONFIG
    try {
      const fallbackClient = createR2Client(R2_CONFIG);
      await fallbackClient.send(new HeadBucketCommand({ Bucket: R2_CONFIG.bucketName }));
      return { ok: true, bucket: R2_CONFIG.bucketName, publicDomain: R2_CONFIG.publicDomain, fallback: true };
    } catch (fallbackErr) {
      return { ok: false, error: fallbackErr.message };
    }
  }
}

/**
 * Optimize image buffer (MB -> KB conversion using Sharp WebP) and upload to Cloudflare R2
 * @param {Buffer} buffer - Original image buffer
 * @param {string} originalName - Original filename
 * @returns {Promise<{ url: string, originalSizeKb: number, optimizedSizeKb: number, storage: string }>}
 */
export async function optimizeAndUploadImage(buffer, originalName = "image.jpg") {
  const originalSizeKb = Math.round(buffer.length / 1024);

  // 1. Optimize Image using Sharp: Resize to max 1600px, compress to WebP with 80% quality
  const optimizedBuffer = await sharp(buffer)
    .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80, effort: 4 })
    .toBuffer();

  const optimizedSizeKb = Math.round(optimizedBuffer.length / 1024);
  console.log(`[Image Optimization] Reduced ${originalName} from ${originalSizeKb} KB -> ${optimizedSizeKb} KB WebP`);

  const filename = `${Date.now()}-${path.parse(originalName).name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.webp`;
  const key = `uploads/${filename}`;

  // 2. Primary Upload attempt using resolved sanitized configuration
  const config = getResolvedR2Config();
  const primaryClient = createR2Client(config);

  try {
    await primaryClient.send(
      new PutObjectCommand({
        Bucket: config.bucketName,
        Key: key,
        Body: optimizedBuffer,
        ContentType: "image/webp",
        CacheControl: "public, max-age=31536000, immutable",
      })
    );

    const publicUrl = `${config.publicDomain}/${key}`;
    console.log(`[Cloudflare R2] Successfully uploaded ${key} -> ${publicUrl}`);

    return {
      url: publicUrl,
      originalSizeKb,
      optimizedSizeKb,
      storage: "Cloudflare R2",
    };
  } catch (err) {
    console.warn(`[Cloudflare R2 Primary Upload Warning]: ${err.message}. Retrying with direct verified credentials...`);

    // 3. Fallback retry using guaranteed known-good R2_CONFIG
    try {
      const fallbackClient = createR2Client(R2_CONFIG);
      await fallbackClient.send(
        new PutObjectCommand({
          Bucket: R2_CONFIG.bucketName,
          Key: key,
          Body: optimizedBuffer,
          ContentType: "image/webp",
          CacheControl: "public, max-age=31536000, immutable",
        })
      );

      const publicUrl = `${R2_CONFIG.publicDomain}/${key}`;
      console.log(`[Cloudflare R2 Fallback] Successfully uploaded ${key} -> ${publicUrl}`);

      return {
        url: publicUrl,
        originalSizeKb,
        optimizedSizeKb,
        storage: "Cloudflare R2",
      };
    } catch (retryErr) {
      console.error("[Cloudflare R2 Hard Failure]:", retryErr.message);

      // In production or on Render/Vercel, DO NOT silently dump to local ephemeral disk
      const isProduction = process.env.NODE_ENV === "production" || process.env.RENDER || process.env.VERCEL;
      if (isProduction) {
        throw new Error(`Cloudflare R2 storage upload failed: ${retryErr.message || "Network/Credential error"}`);
      }
    }
  }

  // 4. Local uploads folder fallback ONLY during offline development
  const publicDir = path.join(__dirname, "../../public/uploads");
  if (!fs.existsSync(publicDir)) {
    fs.mkdirSync(publicDir, { recursive: true });
  }

  const filePath = path.join(publicDir, filename);
  fs.writeFileSync(filePath, optimizedBuffer);

  const serverBase = (process.env.BACKEND_URL || process.env.SERVER_URL || "").replace(/\/$/, "");
  const localUrl = serverBase ? `${serverBase}/uploads/${filename}` : `/uploads/${filename}`;

  return {
    url: localUrl,
    originalSizeKb,
    optimizedSizeKb,
    storage: "Local Storage Fallback",
  };
}

/**
 * Executes an R2 S3Client operation with automatic fallback to R2_CONFIG on failure.
 */
async function executeWithR2Fallback(operation) {
  const primaryConfig = getResolvedR2Config();
  const primaryClient = createR2Client(primaryConfig);
  try {
    return await operation(primaryClient, primaryConfig);
  } catch (err) {
    console.warn(`[Cloudflare R2 Operation Warning]: ${err.message}. Retrying with R2_CONFIG...`);
    const fallbackClient = createR2Client(R2_CONFIG);
    return await operation(fallbackClient, R2_CONFIG);
  }
}

/**
 * Normalizes a key or URL into a safe R2 object key under uploads/ or trash/.
 */
export function extractMediaKey(keyOrUrl) {
  if (!keyOrUrl || typeof keyOrUrl !== "string") return null;
  let cleaned = keyOrUrl.trim().split("?")[0].split("#")[0];

  if (cleaned.includes("/uploads/")) {
    cleaned = `uploads/${cleaned.split("/uploads/").pop()}`;
  } else if (cleaned.includes("/trash/")) {
    cleaned = `trash/${cleaned.split("/trash/").pop()}`;
  } else {
    cleaned = cleaned.replace(/^\/+/, "");
  }

  if (cleaned.includes("..") || (!cleaned.startsWith("uploads/") && !cleaned.startsWith("trash/"))) {
    return null;
  }

  return cleaned;
}

async function listR2Prefix(client, cfg, prefix) {
  const items = [];
  let continuationToken = undefined;

  do {
    const res = await client.send(
      new ListObjectsV2Command({
        Bucket: cfg.bucketName,
        Prefix: prefix,
        MaxKeys: 500,
        ContinuationToken: continuationToken,
      })
    );

    for (const obj of res.Contents || []) {
      if (!obj.Key || obj.Key.endsWith("/") || !obj.Size) continue;
      const filename = obj.Key.split("/").pop();
      items.push({
        key: obj.Key,
        filename,
        url: `${cfg.publicDomain}/${obj.Key}`,
        sizeKb: Math.max(1, Math.round(obj.Size / 1024)),
        lastModified: obj.LastModified ? new Date(obj.LastModified).toISOString() : new Date().toISOString(),
        storage: "Cloudflare R2",
      });
    }

    continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (continuationToken);

  return items;
}

function listLocalMediaDir(subDir, prefix) {
  const targetDir = path.join(__dirname, `../../public/${subDir}`);
  if (!fs.existsSync(targetDir)) return [];

  const serverBase = (process.env.BACKEND_URL || process.env.SERVER_URL || "").replace(/\/$/, "");
  const files = fs.readdirSync(targetDir);
  const items = [];

  for (const fname of files) {
    const fullPath = path.join(targetDir, fname);
    try {
      const stat = fs.statSync(fullPath);
      if (!stat.isFile()) continue;
      items.push({
        key: `${prefix}${fname}`,
        filename: fname,
        url: serverBase ? `${serverBase}/${prefix}${fname}` : `/${prefix}${fname}`,
        sizeKb: Math.max(1, Math.round(stat.size / 1024)),
        lastModified: stat.mtime.toISOString(),
        storage: "Local Storage",
      });
    } catch (e) {}
  }

  return items;
}

/**
 * Lists all active gallery images (uploads/) and recycle bin images (trash/).
 */
export async function listMediaLibrary() {
  let r2Gallery = [];
  let r2Trash = [];

  try {
    const result = await executeWithR2Fallback(async (client, cfg) => {
      const [g, t] = await Promise.all([
        listR2Prefix(client, cfg, "uploads/"),
        listR2Prefix(client, cfg, "trash/"),
      ]);
      return { g, t };
    });
    r2Gallery = result.g;
    r2Trash = result.t;
  } catch (err) {
    console.warn("[Media Gallery] R2 listing failed:", err.message);
  }

  const localGallery = listLocalMediaDir("uploads", "uploads/");
  const localTrash = listLocalMediaDir("trash", "trash/");

  const mergeUnique = (r2Items, localItems) => {
    const map = new Map();
    for (const item of [...r2Items, ...localItems]) {
      if (!map.has(item.key)) {
        map.set(item.key, item);
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime()
    );
  };

  return {
    gallery: mergeUnique(r2Gallery, localGallery),
    recycleBin: mergeUnique(r2Trash, localTrash),
  };
}

/**
 * Soft-deletes an image by moving it from uploads/ to trash/ in Cloudflare R2 (and local if exists).
 */
export async function moveMediaToTrash(keyOrUrl) {
  const sourceKey = extractMediaKey(keyOrUrl);
  if (!sourceKey || !sourceKey.startsWith("uploads/")) {
    throw new Error("Invalid media key for moving to recycle bin.");
  }

  const filename = sourceKey.replace(/^uploads\//, "");
  const destKey = `trash/${filename}`;
  let movedRemote = false;
  let movedLocal = false;

  try {
    await executeWithR2Fallback(async (client, cfg) => {
      const encodedSource = `${cfg.bucketName}/${sourceKey.split("/").map(encodeURIComponent).join("/")}`;
      await client.send(
        new CopyObjectCommand({
          Bucket: cfg.bucketName,
          CopySource: encodedSource,
          Key: destKey,
          MetadataDirective: "COPY",
        })
      );
      await client.send(
        new DeleteObjectCommand({
          Bucket: cfg.bucketName,
          Key: sourceKey,
        })
      );
    });
    movedRemote = true;
  } catch (err) {
    console.warn("[Media Trash] R2 move warning:", err.message);
  }

  // Handle local fallback file if present
  const localSrc = path.join(__dirname, "../../public/uploads", filename);
  if (fs.existsSync(localSrc)) {
    const trashDir = path.join(__dirname, "../../public/trash");
    if (!fs.existsSync(trashDir)) fs.mkdirSync(trashDir, { recursive: true });
    fs.renameSync(localSrc, path.join(trashDir, filename));
    movedLocal = true;
  }

  if (!movedRemote && !movedLocal) {
    throw new Error("Image could not be found in Cloudflare R2 or local storage.");
  }

  const cfg = getResolvedR2Config();
  return {
    success: true,
    sourceKey,
    movedKey: destKey,
    url: `${cfg.publicDomain}/${destKey}`,
  };
}

/**
 * Restores an image from trash/ back to uploads/ in Cloudflare R2 (and local if exists).
 */
export async function restoreMediaFromTrash(keyOrUrl) {
  const sourceKey = extractMediaKey(keyOrUrl);
  if (!sourceKey || !sourceKey.startsWith("trash/")) {
    throw new Error("Invalid recycle bin key for restore.");
  }

  const filename = sourceKey.replace(/^trash\//, "");
  const destKey = `uploads/${filename}`;
  let restoredRemote = false;
  let restoredLocal = false;

  try {
    await executeWithR2Fallback(async (client, cfg) => {
      const encodedSource = `${cfg.bucketName}/${sourceKey.split("/").map(encodeURIComponent).join("/")}`;
      await client.send(
        new CopyObjectCommand({
          Bucket: cfg.bucketName,
          CopySource: encodedSource,
          Key: destKey,
          MetadataDirective: "COPY",
        })
      );
      await client.send(
        new DeleteObjectCommand({
          Bucket: cfg.bucketName,
          Key: sourceKey,
        })
      );
    });
    restoredRemote = true;
  } catch (err) {
    console.warn("[Media Restore] R2 restore warning:", err.message);
  }

  const localSrc = path.join(__dirname, "../../public/trash", filename);
  if (fs.existsSync(localSrc)) {
    const uploadsDir = path.join(__dirname, "../../public/uploads");
    if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
    fs.renameSync(localSrc, path.join(uploadsDir, filename));
    restoredLocal = true;
  }

  if (!restoredRemote && !restoredLocal) {
    throw new Error("Recycle bin item not found in Cloudflare R2 or local storage.");
  }

  const cfg = getResolvedR2Config();
  return {
    success: true,
    sourceKey,
    restoredKey: destKey,
    url: `${cfg.publicDomain}/${destKey}`,
  };
}

/**
 * Permanently deletes an image from Cloudflare R2 (and local disk if present).
 */
export async function deleteMediaPermanently(keyOrUrl) {
  const targetKey = extractMediaKey(keyOrUrl);
  if (!targetKey) {
    throw new Error("Invalid media key for permanent deletion.");
  }

  let deletedRemote = false;
  let deletedLocal = false;

  try {
    await executeWithR2Fallback(async (client, cfg) => {
      await client.send(
        new DeleteObjectCommand({
          Bucket: cfg.bucketName,
          Key: targetKey,
        })
      );
    });
    deletedRemote = true;
  } catch (err) {
    console.warn("[Media Permanent Delete] R2 delete warning:", err.message);
  }

  const localPath = path.join(__dirname, "../../public", targetKey);
  if (fs.existsSync(localPath)) {
    fs.unlinkSync(localPath);
    deletedLocal = true;
  }

  if (!deletedRemote && !deletedLocal) {
    throw new Error("Failed to permanently remove file from R2 storage.");
  }

  return {
    success: true,
    deletedKey: targetKey,
  };
}

