import { S } from "./resolutions.js";

const MAX_PHOTO_BYTES = 40 * 1024 * 1024;
const MAX_PHOTO_PIXELS = 40_000_000;

function canvas(n) {
  const c = document.createElement("canvas");
  c.width = c.height = n;
  return c;
}

export function context(c) {
  const ctx = c.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas is unavailable in this browser");
  return ctx;
}

export function rgbToCanvas(rgb, n) {
  const c = canvas(n),
    x = context(c),
    im = x.createImageData(n, n);
  for (let i = 0, j = 0; i < rgb.length; i += 3, j += 4) {
    im.data[j] = rgb[i];
    im.data[j + 1] = rgb[i + 1];
    im.data[j + 2] = rgb[i + 2];
    im.data[j + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  return c;
}

export function getRGB(c) {
  const data = context(c).getImageData(0, 0, c.width, c.height).data;
  const out = new Uint8Array(c.width * c.height * 3);
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
    out[j] = data[i];
    out[j + 1] = data[i + 1];
    out[j + 2] = data[i + 2];
  }
  return out;
}

export function scale(c, n, smooth = true) {
  const dest = canvas(n),
    x = context(dest);
  x.imageSmoothingEnabled = smooth;
  x.imageSmoothingQuality = "high";
  x.drawImage(c, 0, 0, n, n);
  return dest;
}

function fit(img, n) {
  const c = canvas(n),
    x = context(c);
  x.fillStyle = "#101010";
  x.fillRect(0, 0, n, n);
  const w = img.naturalWidth || img.width,
    h = img.naturalHeight || img.height;
  const ratio = Math.min(n / w, n / h);
  const dw = Math.max(1, Math.round(w * ratio)),
    dh = Math.max(1, Math.round(h * ratio));
  x.imageSmoothingQuality = "high";
  x.drawImage(img, Math.floor((n - dw) / 2), Math.floor((n - dh) / 2), dw, dh);
  return c;
}

export async function decodePhoto(file) {
  if (!file.size) throw new Error("File is empty");
  if (file.size > MAX_PHOTO_BYTES)
    throw new Error("File exceeds the 40 MB limit");
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const matches = (bytes, offset = 0) =>
    bytes.every((byte, i) => header[offset + i] === byte);
  const isPNG = matches([137, 80, 78, 71, 13, 10, 26, 10]);
  const isJPEG = matches([255, 216, 255]);
  const isWebP = matches([82, 73, 70, 70]) && matches([87, 69, 66, 80], 8);
  if (!isPNG && !isJPEG && !isWebP) {
    throw new Error(
      "Unsupported or damaged image. Choose a PNG, JPEG or WebP file.",
    );
  }
  // Images are decoded only in an image context, never inserted as HTML.
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } catch {
      throw new Error(
        "Cannot decode this image. Try another PNG, JPEG or WebP file.",
      );
    }
    if (!img.naturalWidth || !img.naturalHeight)
      throw new Error("Image is empty");
    if (img.naturalWidth * img.naturalHeight > MAX_PHOTO_PIXELS) {
      throw new Error("Image exceeds 40 megapixels");
    }
    return { H: fit(img, S.H), L: fit(img, S.L) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function png(c) {
  return new Promise((resolve, reject) =>
    c.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not create PNG"));
    }, "image/png"),
  );
}

export function saveFile(blob, name) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
