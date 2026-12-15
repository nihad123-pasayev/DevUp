import { supabase } from "./supabaseclient.js";

// All profile-post image handling lives here. Today the files go to the Supabase
// Storage bucket "profile-posts"; moving to Cloudinary or R2 later means changing
// only uploadPostImage / postImageUrl / removePostImages in this file.

export const POST_BUCKET = "profile-posts";

const FULL_SIDE = 1280;
const THUMB_SIDE = 480;
const MAX_FULL_BYTES = 700 * 1024;
const MAX_THUMB_BYTES = 150 * 1024;
const ALLOWED = /^image\/(png|jpe?g|webp)$/;

async function render(bitmap, maxSide, quality) {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  let blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality));
  if (!blob || blob.type !== "image/webp") {
    blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  }
  return blob;
}

// Re-encodes through a canvas: shrinks the image and drops EXIF data (GPS, camera).
async function shrink(bitmap, maxSide, maxBytes) {
  for (const quality of [0.82, 0.7, 0.58, 0.45]) {
    const blob = await render(bitmap, maxSide, quality);
    if (blob && blob.size <= maxBytes) return blob;
  }
  throw new Error("This image is too large. Try a smaller one.");
}

function extension(blob) {
  return blob.type === "image/jpeg" ? "jpg" : "webp";
}

export async function uploadPostImage(userId, postId, file) {
  if (!ALLOWED.test(file.type)) {
    throw new Error("Only PNG, JPG and WebP images are allowed.");
  }
  if (typeof createImageBitmap !== "function") {
    throw new Error("Your browser cannot prepare images for upload.");
  }
  const bitmap = await createImageBitmap(file);
  let full;
  let thumb;
  try {
    full = await shrink(bitmap, FULL_SIDE, MAX_FULL_BYTES);
    thumb = await shrink(bitmap, THUMB_SIDE, MAX_THUMB_BYTES);
  } finally {
    if (bitmap.close) bitmap.close();
  }

  const imagePath = `${userId}/${postId}.${extension(full)}`;
  const thumbPath = `${userId}/${postId}-t.${extension(thumb)}`;
  const storage = supabase.storage.from(POST_BUCKET);

  const a = await storage.upload(imagePath, full, { contentType: full.type, cacheControl: "31536000" });
  if (a.error) throw new Error("Could not upload the image. Please try again.");
  const b = await storage.upload(thumbPath, thumb, { contentType: thumb.type, cacheControl: "31536000" });
  if (b.error) {
    await storage.remove([imagePath]);
    throw new Error("Could not upload the image. Please try again.");
  }
  return { imagePath, thumbPath };
}

export function postImageUrl(path) {
  return supabase.storage.from(POST_BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function removePostImages(paths) {
  const list = paths.filter(Boolean);
  if (!list.length) return;
  try {
    await supabase.storage.from(POST_BUCKET).remove(list);
  } catch {
    /* best effort: the database row is the source of truth */
  }
}

// Used when a user deletes their account: clears the whole folder.
export async function removeAllPostImages(userId) {
  try {
    const storage = supabase.storage.from(POST_BUCKET);
    const { data } = await storage.list(userId, { limit: 100 });
    if (data?.length) await storage.remove(data.map((f) => `${userId}/${f.name}`));
  } catch {
    /* best effort */
  }
}

/* ---------------- Chat attachments (private bucket "chat-files") ---------------- */

export const CHAT_BUCKET = "chat-files";
const CHAT_IMAGE_SIDE = 1600;
const MAX_CHAT_BYTES = 5 * 1024 * 1024;
const MAX_CHAT_IMAGE_BYTES = 800 * 1024;
const MAX_PICK = 15 * 1024 * 1024;

// Prepares a picked file for a chat: images are resized, PDFs are kept as is.
export async function prepareChatFile(file) {
  if (file.type === "application/pdf") {
    if (file.size > MAX_CHAT_BYTES) throw new Error("PDF files can be up to 5 MB.");
    return { blob: file, type: "pdf", name: file.name || "document.pdf", ext: "pdf", contentType: "application/pdf" };
  }
  if (!ALLOWED.test(file.type)) throw new Error("You can send PNG, JPG, WebP images and PDF files.");
  if (file.size > MAX_PICK) throw new Error("Choose an image under 15 MB.");
  if (typeof createImageBitmap !== "function") throw new Error("Your browser cannot prepare images for upload.");
  const bitmap = await createImageBitmap(file);
  try {
    const blob = await shrink(bitmap, CHAT_IMAGE_SIDE, MAX_CHAT_IMAGE_BYTES);
    return { blob, type: "image", name: file.name || "image", ext: extension(blob), contentType: blob.type };
  } finally {
    if (bitmap.close) bitmap.close();
  }
}

export async function uploadChatFile(conversationId, prepared) {
  const path = `${conversationId}/${crypto.randomUUID()}.${prepared.ext}`;
  const { error } = await supabase.storage
    .from(CHAT_BUCKET)
    .upload(path, prepared.blob, { contentType: prepared.contentType, cacheControl: "3600" });
  if (error) throw new Error("Could not upload the file. Please try again.");
  return path;
}

const signedCache = new Map(); // key -> { url, expires }

// Short-lived link; cached so scrolling does not request the same file again.
export async function chatFileUrl(path, downloadName) {
  const key = path + "|" + (downloadName || "");
  const hit = signedCache.get(key);
  if (hit && hit.expires > Date.now() + 60_000) return hit.url;
  const { data, error } = await supabase.storage
    .from(CHAT_BUCKET)
    .createSignedUrl(path, 3600, downloadName ? { download: downloadName } : undefined);
  if (error || !data) return null;
  signedCache.set(key, { url: data.signedUrl, expires: Date.now() + 3600 * 1000 });
  return data.signedUrl;
}

export async function removeChatFiles(paths) {
  const list = paths.filter(Boolean);
  if (!list.length) return;
  try {
    await supabase.storage.from(CHAT_BUCKET).remove(list);
  } catch {
    /* best effort */
  }
}

// Used when a user deletes their account: removes the files they sent.
export async function removeMyChatFiles(userId) {
  try {
    const { data } = await supabase
      .from("messages")
      .select("attachment_path")
      .eq("sender_id", userId)
      .not("attachment_path", "is", null)
      .limit(1000);
    await removeChatFiles((data ?? []).map((m) => m.attachment_path));
  } catch {
    /* best effort */
  }
}


// ---- Article cover images (bucket "article-covers") ----
export const COVER_BUCKET = "article-covers";

export async function uploadArticleCover(userId, file) {
  if (!ALLOWED.test(file.type)) {
    throw new Error("Only PNG, JPG and WebP images are allowed.");
  }
  if (typeof createImageBitmap !== "function") {
    throw new Error("Your browser cannot prepare images for upload.");
  }
  const bitmap = await createImageBitmap(file);
  let blob;
  try {
    blob = await shrink(bitmap, 1280, 700 * 1024);
  } finally {
    if (bitmap.close) bitmap.close();
  }
  const path = `${userId}/${crypto.randomUUID()}.${extension(blob)}`;
  const { error } = await supabase.storage
    .from(COVER_BUCKET)
    .upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
  if (error) throw new Error("Could not upload the image. Please try again.");
  return path;
}

export function articleCoverUrl(path) {
  return path ? supabase.storage.from(COVER_BUCKET).getPublicUrl(path).data.publicUrl : null;
}

export async function removeArticleCover(path) {
  if (!path) return;
  try {
    await supabase.storage.from(COVER_BUCKET).remove([path]);
  } catch {
    /* a leftover file is harmless */
  }
}
