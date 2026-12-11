import test from "node:test";
import assert from "node:assert/strict";
import {
  adjacentRGB,
  adjacentSeed,
  normalized,
  seededRGB,
} from "../js/generation.js";
import { encodeRGB, encodeSeed, decodeAddress } from "../js/addresses.js";

test("room neighbors wrap at both ends of the 128-bit range", () => {
  const first = "random:" + "0".repeat(32);
  const last = "random:" + "f".repeat(32);
  assert.equal(adjacentSeed(first, -1), last);
  assert.equal(adjacentSeed(last, 1), first);
});

test("moving back restores all RGB bytes, including carries", () => {
  const rgb = new Uint8Array([0, 255, 255, 0, 0, 0]);
  assert.deepEqual(adjacentRGB(adjacentRGB(rgb, 1), -1), rgb);
});

test("normalized names generate reproducible images and UTF-8 seed addresses", async () => {
  const name = normalized("  ＢＡＢＥＬ Ω  ");
  assert.equal(name, "babel ω");
  const seed = "name:" + name;
  const room = await decodeAddress(encodeSeed(seed, "H"));
  assert.equal(room.seed, seed);
  assert.equal(room.q, "H");
  assert.deepEqual(seededRGB(seed, 64), seededRGB(room.seed, 64));
});

test("hex, raw and compressed pixels round trip", async () => {
  for (const q of ["L", "H"]) {
    const n = q === "L" ? 64 : 512;
    for (const rgb of [
      new Uint8Array(n * n * 3),
      new Uint8Array(n * n * 3).fill(83),
      seededRGB("noise", n),
    ]) {
      const address = await encodeRGB(rgb, q);
      const room = await decodeAddress(address);
      assert.equal(room.q, q);
      assert.deepEqual(room.rgb, rgb);
    }
  }
});

test("malformed, oversized and truncated addresses are rejected", async () => {
  for (const input of [
    "",
    "0".repeat(2000001),
    "BV1-L-R-AA",
    "BV1-H-S-_w",
    "BV1-L-Z-AAAA",
  ]) {
    await assert.rejects(decodeAddress(input));
  }
});
