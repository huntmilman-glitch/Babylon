const seedEncoder = new TextEncoder();
const ROOM_MASK = (1n << 128n) - 1n;

export function normalized(value) {
  return value.trim().normalize("NFKC").toLocaleLowerCase("ru");
}

// BV1 compatibility: do not change the hash or PRNG without a new version.
export function seededRGB(seed, n) {
  let h = 2166136261;
  for (const b of seedEncoder.encode(seed))
    h = Math.imul(h ^ b, 16777619) >>> 0;
  const rgb = new Uint8Array(n * n * 3);
  for (let i = 0; i < rgb.length; i++) {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    rgb[i] = (t ^ (t >>> 14)) >>> 24;
  }
  return rgb;
}

export function randomSeed() {
  const words = crypto.getRandomValues(new Uint32Array(4));
  return (
    "random:" +
    Array.from(words, (x) => x.toString(16).padStart(8, "0")).join("")
  );
}

export function adjacentSeed(seed, delta) {
  if (!/^random:[0-9a-f]{32}$/.test(seed)) return null;
  const id = (BigInt("0x" + seed.slice(7)) + BigInt(delta)) & ROOM_MASK;
  return "random:" + id.toString(16).padStart(32, "0");
}

export function adjacentRGB(source, delta) {
  const rgb = source.slice();
  // Add or subtract the repeating RGB stride as one big-endian integer.
  const stride = [73, 113, 151];
  let carry = 0;
  for (let i = rgb.length - 1; i >= 0; i--) {
    const step = stride[i % 3];
    const value = rgb[i] + delta * step + carry;
    rgb[i] = value & 255;
    carry = Math.floor(value / 256);
  }
  return rgb;
}
