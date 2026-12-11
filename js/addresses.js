import { S } from "./resolutions.js";

export const PREFIX = "BV1";
export const MAX_ADDRESS_INPUT = 2_000_000;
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

function unb64(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value) || value.length % 4 === 1)
    throw new Error("Invalid address");
  if (Uint8Array.fromBase64)
    return Uint8Array.fromBase64(value, { alphabet: "base64url" });
  return Uint8Array.from(
    atob(value.replace(/-/g, "+").replace(/_/g, "/")),
    (c) => c.charCodeAt(0),
  );
}

async function pack(rgb) {
  if (!globalThis.CompressionStream) return null;
  try {
    return new Uint8Array(
      await new Response(
        new Blob([rgb]).stream().pipeThrough(new CompressionStream("deflate")),
      ).arrayBuffer(),
    );
  } catch {
    return null;
  }
}

async function unpack(data, limit) {
  if (!globalThis.DecompressionStream)
    throw new Error("This browser does not support compressed addresses");
  const reader = new Blob([data])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"))
    .getReader();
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
    throw error;
  } finally {
    reader.releaseLock();
  }
  if (offset !== limit)
    throw new Error("Image size does not match the address");
  return result;
}

export function encodeSeed(seed, q) {
  return `${PREFIX}-${q}-S-${b64(encoder.encode(seed))}`;
}

export async function encodeRGB(raw, q) {
  if (raw.length !== S[q] ** 2 * 3)
    throw new Error("Data size does not match the resolution");
  if (!raw.some((v) => v !== 0)) return "0".repeat(raw.length * 2);
  const packed = await pack(raw);
  const use = packed && packed.length < raw.length;
  return `${PREFIX}-${q}-${use ? "Z" : "R"}-${b64(use ? packed : raw)}`;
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
      : new Uint8Array(S[hexQ] ** 2 * 3);
    if (!Uint8Array.fromHex)
      for (let i = 0; i < rgb.length; i++)
        rgb[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
    return { q: hexQ, kind: "raw", rgb, address: s.toLowerCase() };
  }
  const match = /^BV1-([LH])-([SRZ])-([A-Za-z0-9_-]+)$/.exec(s);
  if (!match) throw new Error("Expected a full hexadecimal or BV1 address");
  const [, q, type, body] = match;
  const length = S[q] ** 2 * 3;
  if (type === "S" && body.length > 5334) throw new Error("Name is too long");
  const raw = unb64(body);
  if (type === "S") {
    if (raw.length > 4000) throw new Error("Name is too long");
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
