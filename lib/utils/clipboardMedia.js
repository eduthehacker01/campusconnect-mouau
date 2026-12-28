"use client";

const MIME_TO_EXT = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

/**
 * Extracts a pasted image File from a ClipboardEvent's clipboardData.
 * Returns null if no image was pasted so normal text pasting is untouched.
 */
export function extractClipboardImageFile(clipboardData) {
  if (!clipboardData) return null;

  let rawFile = null;
  const items = clipboardData.items;
  if (items && items.length > 0) {
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item && typeof item.type === "string" && item.type.startsWith("image/")) {
        const f = item.getAsFile?.();
        if (f) {
          rawFile = f;
          break;
        }
      }
    }
  }

  if (!rawFile && clipboardData.files && clipboardData.files.length > 0) {
    for (let i = 0; i < clipboardData.files.length; i += 1) {
      const f = clipboardData.files[i];
      if (f && typeof f.type === "string" && f.type.startsWith("image/")) {
        rawFile = f;
        break;
      }
    }
  }

  if (!rawFile) return null;

  const mime = rawFile.type || "image/png";
  const ext = MIME_TO_EXT[mime.toLowerCase()] || "png";
  const hasUsefulName =
    rawFile.name &&
    rawFile.name !== "image.png" &&
    rawFile.name !== "blob";

  if (hasUsefulName) return rawFile;

  const filename = `pasted-image-${Date.now()}.${ext}`;
  try {
    return new File([rawFile], filename, { type: mime });
  } catch {
    return rawFile;
  }
}

async function blobToPngBlob(blob) {
  if (blob.type === "image/png") return blob;
  const bitmapUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode image"));
      el.src = bitmapUrl;
    });
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || img.width || 1;
    canvas.height = img.naturalHeight || img.height || 1;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.drawImage(img, 0, 0);
    const pngBlob = await new Promise((resolve) =>
      canvas.toBlob((out) => resolve(out), "image/png")
    );
    if (!pngBlob) throw new Error("PNG conversion failed");
    return pngBlob;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

async function urlToPngBlobViaImage(url) {
  const img = await new Promise((resolve, reject) => {
    const el = new window.Image();
    el.crossOrigin = "anonymous";
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Image load failed"));
    el.src = url;
  });
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth || img.width || 1;
  canvas.height = img.naturalHeight || img.height || 1;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.drawImage(img, 0, 0);
  const pngBlob = await new Promise((resolve) =>
    canvas.toBlob((out) => resolve(out), "image/png")
  );
  if (!pngBlob) throw new Error("PNG export failed");
  return pngBlob;
}

/**
 * Copies an image URL into the OS clipboard as an `image/png` ClipboardItem
 * so it can be pasted directly into WhatsApp, ChatGPT, docs, or chat.
 */
export async function copyImageToClipboard(imageUrl) {
  if (!imageUrl) return { ok: false, error: "No image available." };
  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard?.write ||
    typeof window.ClipboardItem === "undefined"
  ) {
    return {
      ok: false,
      error: "Right-click the photo and choose Copy image.",
    };
  }

  try {
    let pngBlob = null;
    try {
      const res = await fetch(imageUrl, { mode: "cors" });
      if (res.ok) {
        const blob = await res.blob();
        pngBlob = await blobToPngBlob(blob);
      }
    } catch {
      pngBlob = null;
    }

    if (!pngBlob) {
      pngBlob = await urlToPngBlobViaImage(imageUrl);
    }

    await navigator.clipboard.write([
      new window.ClipboardItem({ "image/png": pngBlob }),
    ]);
    return { ok: true, error: null };
  } catch {
    return {
      ok: false,
      error: "Right-click the photo and choose Copy image.",
    };
  }
}
