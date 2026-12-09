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
