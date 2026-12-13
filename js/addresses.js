import { S } from "./resolutions.js";

export const PREFIX = "BV1";
export const MAX_ADDRESS_INPUT = 2_000_000;
const MAX_SEED_BYTES = 4000;
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

function b64(bytes) {
  if (bytes.toBase64)
    return bytes.toBase64({ alphabet: "base64url", omitPadding: true });
  let str = "";
  for (let i = 0; i < bytes.length; i += 16384)
    str += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function unb64(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value) || value.length % 4 === 1)
    throw new Error("Invalid address");
  if (Uint8Array.fromBase64)
    return Uint8Array.fromBase64(value, { alphabet: "base64url" });
  const bytes = new Uint8Array(Math.floor((value.length * 3) / 4));
  // Decode whole base64 quartets and yield between blocks on older engines.
  for (let offset = 0; offset < value.length; offset += 65536) {
    if (offset) await yieldToBrowser();
    const block = value
      .slice(offset, offset + 65536)
      .replace(/-/g, "+")
      .replace(/_/g, "/");
    const binary = atob(block);
    const start = (offset / 4) * 3;
    for (let i = 0; i < binary.length; i++)
      bytes[start + i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function pack(rgb, signal) {
  signal?.throwIfAborted();
  // Only emit Z when this browser can also reopen it. R preserves all bytes.
  if (!globalThis.CompressionStream || !globalThis.DecompressionStream)
    return null;
  try {
    const compressed = new Blob([rgb])
      .stream()
      .pipeThrough(new CompressionStream("deflate"), { signal });
    return new Uint8Array(await new Response(compressed).arrayBuffer());
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    if (signal?.aborted)
      throw new DOMException("Encoding cancelled", "AbortError");
    // Some browsers expose the constructor but reject deflate.
    return null;
  }
}

async function unpack(data, limit) {
  if (!globalThis.DecompressionStream)
    throw new Error("This browser does not support compressed addresses");
  let inflater;
  try {
    inflater = new DecompressionStream("deflate");
  } catch {
    throw new Error("This browser cannot decompress deflate addresses");
  }
  const reader = new Blob([data]).stream().pipeThrough(inflater).getReader();
  const result = new Uint8Array(limit);
  let offset = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > limit)
        throw new Error("Address exceeds the image size");
      result.set(value, offset);
      offset += value.length;
    }
  } catch (error) {
    try {
      await reader.cancel();
    } catch {
      /* Original error takes precedence. */
    }
    if (error instanceof TypeError)
      throw new Error("Invalid or truncated deflate data");
    throw error;
  } finally {
    reader.releaseLock();
  }
  if (offset !== limit)
    throw new Error("Image size does not match the address");
  return result;
}

export function encodeSeed(seed, q) {
  const bytes = encoder.encode(seed);
  if (bytes.length > MAX_SEED_BYTES) throw new Error("Name is too long");
  return `${PREFIX}-${q}-S-${b64(bytes)}`;
}

export async function encodeRGB(raw, q, signal) {
  signal?.throwIfAborted();
  if (raw.length !== S[q] ** 2 * 3)
    throw new Error("Data size does not match the resolution");
  if (!raw.some((v) => v !== 0)) return "0".repeat(raw.length * 2);
  const packed = await pack(raw, signal);
  signal?.throwIfAborted();
  const use = packed && packed.length < raw.length;
  const bytes = use ? packed : raw;
  const prefix = `${PREFIX}-${q}-${use ? "Z" : "R"}-`;
  if (bytes.toBase64 || bytes.length <= 98304) return prefix + b64(bytes);
  // A multiple of three keeps base64 groups aligned between chunks.
  const chunks = [];
  for (let offset = 0; offset < bytes.length; offset += 98304) {
    if (offset) await yieldToBrowser();
    signal?.throwIfAborted();
    chunks.push(b64(bytes.subarray(offset, offset + 98304)));
  }
  return prefix + chunks.join("");
}

export async function decodeAddress(input) {
  if (input.length > MAX_ADDRESS_INPUT) throw new Error("Address is too long");
  const s = input.replace(/\s/g, "");
  if (s.length > S.H ** 2 * 6) throw new Error("Address is too long");
  const hexQ =
    s.length === S.L ** 2 * 6 ? "L" : s.length === S.H ** 2 * 6 ? "H" : null;
  if (hexQ && /^[0-9a-f]+$/i.test(s)) {
    const rgb = Uint8Array.fromHex
      ? Uint8Array.fromHex(s)
      : new Uint8Array(s.length / 2);
    if (!Uint8Array.fromHex) {
      for (let i = 0; i < rgb.length; i++) {
        if (i && i % 65536 === 0) await yieldToBrowser();
        rgb[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
      }
    }
    return { q: hexQ, kind: "raw", rgb, address: s.toLowerCase() };
  }
  const match = /^BV1-([LH])-([SRZ])-([A-Za-z0-9_-]+)$/.exec(s);
  if (!match) throw new Error("Expected a full hexadecimal or BV1 address");
  const [, q, type, body] = match;
  const length = S[q] ** 2 * 3;
  if (type === "S" && body.length > Math.ceil((MAX_SEED_BYTES * 4) / 3))
    throw new Error("Name is too long");
  if (type === "Z") {
    // zlib compressBound allows normal deflate overhead even for incompressible RGB.
    const maxBytes =
      length + (length >>> 12) + (length >>> 14) + (length >>> 25) + 13;
    const byteCount = Math.floor((body.length * 3) / 4);
    if (byteCount < 8 || byteCount > maxBytes) {
      throw new Error("Invalid compressed address length for this resolution");
    }
  }
  if (type === "R" && body.length !== (length / 3) * 4) {
    throw new Error("Data size does not match the resolution");
  }
  const raw = await unb64(body);
  if (type === "S") {
    if (raw.length > MAX_SEED_BYTES) throw new Error("Name is too long");
    let seed;
    try {
      seed = decoder.decode(raw);
    } catch {
      throw new Error("Invalid name encoding");
    }
    return { q, kind: "seed", seed, address: s };
  }
  let rgb;
  try {
    rgb = type === "Z" ? await unpack(raw, length) : raw;
  } catch (error) {
    throw new Error("Could not decode compressed address: " + error.message);
  }
  if (rgb.length !== length)
    throw new Error("Data size does not match the resolution");
  return { q, kind: "raw", rgb, address: s };
}
export function yieldToBrowser() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}
