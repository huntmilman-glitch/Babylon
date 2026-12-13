import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { standalone, output } from "../scripts/standalone.mjs";
import { openRecord, neighborRecord } from "../js/rooms.js";
import { MAX_ADDRESS_INPUT } from "../js/addresses.js";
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

test("the downloadable page matches the source modules and CSP hashes", () => {
  const page = readFileSync(output, "utf8");
  assert.equal(page, standalone(), "Run node scripts/standalone.mjs");
  for (const tag of ["style", "script"]) {
    const body = page.split("<" + tag + ">")[1].split("</" + tag + ">")[0];
    const digest = createHash("sha256").update(body).digest("base64");
    assert.ok(page.includes(tag + "-src 'sha256-" + digest + "'"));
  }
  assert.match(
    page,
    new RegExp('id="addressInput"\\s+maxlength="' + MAX_ADDRESS_INPUT + '"'),
  );
});

test("reopening a random room preserves its label and reversible navigation", async () => {
  const seed = "random:" + "f".repeat(32);
  const { rec, q } = await openRecord(encodeSeed(seed, "H"));
  assert.equal(rec.name, "Random room");
  const next = neighborRecord(rec, q, 1);
  assert.equal(next.name, rec.name);
  assert.equal(neighborRecord(next, q, -1).seed, seed);
});

test("full high-resolution hex and raw fit the input cap including whitespace", async () => {
  const hex = "Ab".repeat(512 * 512 * 3);
  assert.equal(
    (await decodeAddress(hex.padEnd(MAX_ADDRESS_INPUT))).address,
    hex.toLowerCase(),
  );
  await assert.rejects(
    decodeAddress(hex.padEnd(MAX_ADDRESS_INPUT + 1)),
    /too long/,
  );
  const address = await encodeRGB(seededRGB("noise", 512), "H");
  assert.equal(address.length, 1048584);
  assert.match(address, /^BV1-H-R-/);
  await assert.rejects(decodeAddress(address.replace("-H-", "-L-")), /size/);
  await assert.rejects(
    decodeAddress(address.replace("-H-R-", "-L-Z-")),
    /compressed address length/,
  );
});

test("expanded Unicode names respect the BV1 UTF-8 byte limit", async () => {
  const seed = "name:" + "a".repeat(3995);
  assert.equal((await decodeAddress(encodeSeed(seed, "L"))).seed, seed);
  assert.throws(
    () => encodeSeed("name:" + normalized("ﷺ".repeat(500)), "L"),
    /too long/,
  );
});

test("cancelled compression cannot fall back to raw pixels", async () => {
  const controller = new AbortController();
  const task = encodeRGB(
    new Uint8Array(512 * 512 * 3).fill(42),
    "H",
    controller.signal,
  );
  controller.abort();
  await assert.rejects(task, { name: "AbortError" });
});

test("legacy base64 and hex decoders preserve bytes across chunks", async (t) => {
  const rgb = seededRGB("noise", 512);
  const address = await encodeRGB(rgb, "H");
  for (const key of ["fromBase64", "fromHex"]) {
    const original = Object.getOwnPropertyDescriptor(Uint8Array, key);
    if (original) {
      t.after(() => Object.defineProperty(Uint8Array, key, original));
      delete Uint8Array[key];
    }
  }
  assert.deepEqual((await decodeAddress(address)).rgb, rgb);
  assert.deepEqual(
    (await decodeAddress(Buffer.from(rgb).toString("hex"))).rgb,
    rgb,
  );
});
