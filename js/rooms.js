import { S } from "./resolutions.js";
import {
  seededRGB,
  randomSeed,
  adjacentSeed,
  adjacentRGB,
} from "./generation.js";
import { rgbToCanvas, getRGB, scale } from "./images.js";
import { encodeRGB, decodeAddress, yieldToBrowser } from "./addresses.js";

function record(data) {
  return { ...data, addresses: {} };
}
export function seedRecord(name, seed) {
  return record({ name, kind: "seed", seed });
}
export function randomRecord() {
  return seedRecord("Random room", randomSeed());
}
export function photoRecord(images, name) {
  return record({ name, kind: "photo", ...images });
}
function rawRecord(rgb, q, name = "Image from address") {
  return record({
    name,
    kind: "raw",
    native: q,
    raw: rgb,
    [q]: rgbToCanvas(rgb, S[q]),
  });
}

export function firstRecord() {
  const rec = rawRecord(new Uint8Array(S.H ** 2 * 3), "H", "First room");
  rec.addresses.L = "0".repeat(S.L ** 2 * 6);
  rec.addresses.H = "0".repeat(S.H ** 2 * 6);
  return rec;
}

export function getCanvas(rec, q) {
  if (rec[q]) return rec[q];
  if (rec.kind === "seed") {
    if (!rec.H) rec.H = rgbToCanvas(seededRGB(rec.seed, S.H), S.H);
    return q === "H" ? rec.H : (rec.L = scale(rec.H, S.L, false));
  }
  return (rec[q] = scale(rec[rec.native], S[q], q === "L"));
}
export async function encodeFrame(rec, q, signal) {
  if (q === "H") await yieldToBrowser();
  signal.throwIfAborted();
  const raw = rec.native === q && rec.raw ? rec.raw : getRGB(getCanvas(rec, q));
  const address = await encodeRGB(raw, q, signal);
  signal.throwIfAborted();
  rec.addresses[q] = address;
  return address;
}
export async function openRecord(input) {
  const data = await decodeAddress(input);
  const rec =
    data.kind === "seed"
      ? seedRecord(
          data.seed.startsWith("name:")
            ? data.seed.slice(5)
            : /^random:[0-9a-f]{32}$/.test(data.seed)
              ? "Random room"
              : "Image from address",
          data.seed,
        )
      : rawRecord(data.rgb, data.q);
  rec.addresses[data.q] = data.address;
  return { rec, q: data.q };
}

export function neighborRecord(current, q, delta) {
  const next =
    current.kind === "seed" ? adjacentSeed(current.seed, delta) : null;
  if (next) return seedRecord("Random room", next);
  const base =
    current.native === q && current.raw
      ? current.raw
      : getRGB(getCanvas(current, q));
  return rawRecord(adjacentRGB(base, delta), q, "Adjacent frame");
}
