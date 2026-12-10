// rng.js — the seeded random source for the mountain pass.
//
// One seed builds one whole pass: the same seed always grows the same nine
// regions, the same quest and the same clue. Nothing here reads the clock or
// Math.random, so a screenshot taken from a seed alone is reproducible.
export function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// An integer in [min, max], inclusive on both ends.
export function nextInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

// One element of a list, uniformly.
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

// A shuffled copy of a list (Fisher-Yates), the original untouched.
export function shuffle(rng, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

// A die roll: 1..sides.
export function die(rng, sides) {
  return 1 + Math.floor(rng() * sides);
}
