// 이미지 업로드: Cloudflare R2 (환경변수 R2_* 가 있으면) / 없으면 서버 폴더 (로컬 개발용)
// 업로드 이미지는 자동 리사이즈 후 webp 로 저장
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { config } from "../config.js";
import { HttpError } from "./http.js";

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const ALLOWED = new Set(["jpeg", "png", "webp"]);
const MIME = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
const EXT = { jpeg: "jpg", png: "png", webp: "webp" };
export const LOCAL_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "uploads");

let s3;
async function r2() {
  if (!s3) {
    const { S3Client } = await import("@aws-sdk/client-s3");
    s3 = new S3Client({
      region: "auto",
      endpoint: `https://${config.r2.accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: config.r2.accessKeyId, secretAccessKey: config.r2.secretAccessKey },
    });
  }
  return s3;
}

const toWebp = (buf, width, height, quality) =>
  sharp(buf)
    .rotate() // 휴대폰 사진 방향 보정
    .resize({ width, height, fit: "inside", withoutEnlargement: true })
    .webp({ quality })
    .toBuffer({ resolveWithObject: true });

/**
 * webp 로 줄이기. maxBytes 가 있으면 품질 → 크기 순으로 낮춰 그 용량 이하로 맞춤.
 * 원본이 이미 작고(크기·용량 기준 안) 변환본보다 가벼우면 원본을 그대로 씀.
 */
async function optimize(buf, meta, { maxWidth, maxHeight, maxBytes, quality }) {
  let w = maxWidth;
  let h = maxHeight;
  let out = await toWebp(buf, w, h, quality);
  for (let q = quality - 10; maxBytes && out.data.length > maxBytes && q >= 50; q -= 10) out = await toWebp(buf, w, h, q);
  while (maxBytes && out.data.length > maxBytes && w > 320) {
    w = Math.round(w * 0.85);
    h = Math.round(h * 0.85);
    out = await toWebp(buf, w, h, 50);
  }

  const upright = !meta.orientation || meta.orientation === 1;
  const fits = meta.width <= maxWidth && meta.height <= maxHeight && (!maxBytes || buf.length <= maxBytes);
  if (upright && fits && buf.length <= out.data.length) {
    return { data: buf, width: meta.width, height: meta.height, format: meta.format };
  }
  return { data: out.data, width: out.info.width, height: out.info.height, format: "webp" };
}

/**
 * @param {Buffer} buf 업로드 원본
 * @param {{ maxWidth?: number, maxHeight?: number, maxBytes?: number, quality?: number, folder?: string }} opt
 * @returns {Promise<{ url: string, width: number, height: number }>}
 */
export async function saveImage(buf, { maxWidth = 1600, maxHeight = 1600, maxBytes = 0, quality = 82, folder = "img" } = {}) {
  let meta;
  try {
    meta = await sharp(buf).metadata();
  } catch {
    throw new HttpError(400, "이미지 파일을 읽을 수 없습니다. jpg, png, webp 파일만 올릴 수 있습니다.");
  }
  if (!ALLOWED.has(meta.format)) throw new HttpError(400, "jpg, png, webp 파일만 올릴 수 있습니다.");

  const img = await optimize(buf, meta, { maxWidth, maxHeight, maxBytes, quality });

  // 업로드마다 고유한 파일명 (교체해도 예전 캐시가 남지 않음). 끝의 가로x세로는 화면에서 width·height 로 씀
  const name = `${folder}/${new Date().toISOString().slice(0, 10)}-${crypto.randomBytes(8).toString("hex")}-${img.width}x${img.height}.${EXT[img.format]}`;

  if (config.r2.enabled) {
    const { PutObjectCommand } = await import("@aws-sdk/client-s3");
    await (await r2()).send(new PutObjectCommand({
      Bucket: config.r2.bucket,
      Key: name,
      Body: img.data,
      ContentType: MIME[img.format],
      CacheControl: "public, max-age=31536000, immutable",
    }));
    return { url: `${config.r2.publicUrl}/${name}`, width: img.width, height: img.height };
  }

  const file = path.join(LOCAL_DIR, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, img.data);
  return { url: `/api/uploads/${name}`, width: img.width, height: img.height };
}
