// map.js — the seeded mountain pass: nine connected regions.
//
// Every region is a small ASCII map, 64 columns by 22 rows. A single trail
// row runs the width of each region so the pass is always walkable from its
// entry to its exit; the region's own character — pines, a river, a cliff
// band, a dark cave, an icy bridge, frozen heights — is scattered off that
// trail, never on it, so generation can never wall the player in.
//
// Tiles: '#' rock wall, '.' trail, ',' rough ground, 'o' boulder, 'T' pine,
// '~' river water, '=' bridge planks, '^' cliff handholds, '_' sheet ice,
// 'S' the old shrine, '>' the way onward, '<' the way back.
import { createRng, nextInt, pick, shuffle } from './rng.js';

export const MAP_W = 64;
export const MAP_H = 22;
export const TRAIL_Y = 11;

export const REGION_DEFS = [
  { name: 'Foothill Trail', blurb: 'Dusty switchbacks under a wide sky.' },
  { name: 'Pinewood Thicket', blurb: 'Tall pines crowd the trail; something moves between them.' },
  { name: 'River Crossing', blurb: 'Cold water hurries past the planks.' },
  { name: 'Old Shrine', blurb: 'A weathered shrine, older than the pass.' },
  { name: 'Cliff Face', blurb: 'Sheer rock. Handholds climb the face.' },
  { name: 'Dark Depths', blurb: 'A cave mouth swallows the daylight.' },
  { name: 'Icy Bridge', blurb: 'A narrow span over a frozen drop.' },
  { name: 'Frozen Heights', blurb: 'Wind and snow scour the high ground.' },
  { name: 'The Summit', blurb: 'The top of the world. The mountain is listening.' },
];

// What each region throws at the player, in the order the pass is walked.
export const REGION_FOES = [
  [{ glyph: 'w', name: 'wild dog', hp: 8, dmg: 3 }],
  [{ glyph: 'w', name: 'grey wolf', hp: 9, dmg: 3 }],
  [{ glyph: 'b', name: 'river bandit', hp: 10, dmg: 4 }],
  [{ glyph: 'g', name: 'grave-wight', hp: 12, dmg: 4 }],
  [{ glyph: 'e', name: 'cliff eagle', hp: 9, dmg: 4 }],
  [
    { glyph: 'k', name: 'cave bat', hp: 6, dmg: 2 },
    { glyph: 's', name: 'cave spider', hp: 8, dmg: 3 },
  ],
  [{ glyph: 'i', name: 'ice sprite', hp: 10, dmg: 4 }],
  [{ glyph: 'y', name: 'frost wraith', hp: 14, dmg: 5 }],
  [{ glyph: 'g', name: 'summit guardian', hp: 15, dmg: 5 }],
];

// Gear the pass hides, and the region each piece waits in (0-based).
export const GEAR_SPOTS = [
  { id: 'torch', name: 'torch', region: 1, note: 'Its flame pushes the dark back.' },
  { id: 'boots', name: 'sturdy boots', region: 2, note: 'Iron-shod soles grip the ice.' },
  { id: 'rope', name: 'climbing rope', region: 3, note: 'Knotted hemp, strong enough to climb on.' },
  { id: 'cloak', name: 'warm cloak', region: 5, note: 'Thick wool, lined against the cold.' },
];

function blankTiles() {
  const tiles = [];
  for (let y = 0; y < MAP_H; y++) {
    const row = [];
    for (let x = 0; x < MAP_W; x++) {
      const edge = x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1;
      row.push(edge ? '#' : '.');
    }
    tiles.push(row);
  }
  return tiles;
}

// Scatter `count` copies of `glyph` on open floor, never on the trail row,
// never within two tiles of an exit, never on a tile already taken.
function scatter(rng, tiles, glyph, count, taken) {
  let placed = 0;
  let guard = 0;
  while (placed < count && guard < 400) {
    guard++;
    const x = nextInt(rng, 2, MAP_W - 3);
    const y = nextInt(rng, 2, MAP_H - 3);
    if (y === TRAIL_Y) continue;
    if (tiles[y][x] !== '.') continue;
    if (Math.abs(x - 2) <= 2 && y === TRAIL_Y) continue;
    if (Math.abs(x - (MAP_W - 3)) <= 2 && y === TRAIL_Y) continue;
    const key = `${x},${y}`;
    if (taken.has(key)) continue;
    taken.add(key);
    tiles[y][x] = glyph;
    placed++;
  }
}

// A free floor tile for an item or a foe: open ground, off the trail row,
// not on an exit, and not already claimed.
export function freeFloor(rng, region, taken) {
  for (let guard = 0; guard < 400; guard++) {
    const x = nextInt(rng, 2, MAP_W - 3);
    const y = nextInt(rng, 2, MAP_H - 3);
    if (y === TRAIL_Y) continue;
    if (region.tiles[y][x] !== '.') continue;
    const key = `${x},${y}`;
    if (taken && taken.has(key)) continue;
    return { x, y };
  }
  return { x: 5, y: TRAIL_Y - 2 };
}

function buildRegion(rng, index) {
  const def = REGION_DEFS[index];
  const tiles = blankTiles();
  const taken = new Set();

  // The trail itself: a clear row from the way in to the way on.
  for (let x = 1; x < MAP_W - 1; x++) tiles[TRAIL_Y][x] = '.';
  // Exits: '<' back (not in the first region), '>' onward (not at the summit).
  if (index > 0) tiles[TRAIL_Y][2] = '<';
  if (index < 8) tiles[TRAIL_Y][MAP_W - 3] = '>';

  if (index === 0) {
    scatter(rng, tiles, ',', 40, taken);
    scatter(rng, tiles, 'o', 5, taken);
  } else if (index === 1) {
    scatter(rng, tiles, 'T', 26, taken);
    scatter(rng, tiles, ',', 24, taken);
  } else if (index === 2) {
    // The river: a band of water with planks across it on the trail row.
    for (let y = 1; y < MAP_H - 1; y++) {
      for (let x = 30; x <= 32; x++) tiles[y][x] = y === TRAIL_Y ? '=' : '~';
    }
    scatter(rng, tiles, 'o', 6, taken);
    scatter(rng, tiles, ',', 16, taken);
  } else if (index === 3) {
    // The shrine stands north of the trail, ringed by worn stones.
    tiles[6][32] = 'S';
    for (const [dx, dy] of [[-2, 0], [2, 0], [0, -1], [-1, 1], [1, 1]]) {
      tiles[6 + dy][32 + dx] = 'o';
    }
    scatter(rng, tiles, ',', 20, taken);
  } else if (index === 4) {
    // The cliff: a rock band the trail must climb, handholds on the trail row.
    for (let y = 1; y < MAP_H - 1; y++) {
      for (let x = 40; x <= 42; x++) tiles[y][x] = y === TRAIL_Y ? '^' : '#';
    }
    scatter(rng, tiles, 'o', 8, taken);
  } else if (index === 5) {
    scatter(rng, tiles, 'o', 16, taken);
    scatter(rng, tiles, ',', 10, taken);
  } else if (index === 6) {
    // The bridge: the whole trail row is sheet ice here.
    for (let x = 1; x < MAP_W - 1; x++) tiles[TRAIL_Y][x] = '_';
    scatter(rng, tiles, 'o', 7, taken);
  } else if (index === 7) {
    scatter(rng, tiles, ',', 34, taken);
    scatter(rng, tiles, 'o', 9, taken);
  } else {
    scatter(rng, tiles, 'o', 6, taken);
    scatter(rng, tiles, ',', 12, taken);
  }

  const region = {
    index,
    name: def.name,
    blurb: def.blurb,
    tiles,
    items: [],
    foes: [],
    visited: false,
    changed: false,
  };

  // Foes: three to five of the region's kind, seeded, off the trail.
  const kinds = REGION_FOES[index];
  const foeCount = nextInt(rng, 3, 5);
  const foeTaken = new Set();
  for (let i = 0; i < foeCount; i++) {
    const kind = pick(rng, kinds);
    const spot = freeFloor(rng, region, foeTaken);
    foeTaken.add(`${spot.x},${spot.y}`);
    region.foes.push({
      ...kind,
      x: spot.x,
      y: spot.y,
      maxHp: kind.hp,
      hp: kind.hp,
    });
  }
  return region;
}

// The whole pass for a seed: nine regions, gear hidden where the brief puts
// it, and the quest's own marker placed for the seed's quest type.
export function buildPass(seed, questType) {
  const rng = createRng(seed);
  const regions = [];
  for (let i = 0; i < 9; i++) regions.push(buildRegion(rng, i));

  // Gear: one piece per spot, on open floor in its region.
  for (const gear of GEAR_SPOTS) {
    const region = regions[gear.region];
    const spot = freeFloor(rng, region, new Set());
    region.items.push({ ...spot, kind: 'gear', id: gear.id, name: gear.name, note: gear.note });
  }

  // The quest's marker, placed where the clue says it is.
  if (questType === 'relic') {
    const region = regions[8];
    const spot = freeFloor(rng, region, new Set());
    region.items.push({ ...spot, kind: 'relic', id: 'relic', name: 'Sunstone Relic', note: 'Warm as a held coal. This is what you came for.' });
  } else if (questType === 'curse') {
    // Three ward-stones: Pinewood, Cliff Face, Icy Bridge.
    for (const regionIndex of [1, 4, 6]) {
      const region = regions[regionIndex];
      const spot = freeFloor(rng, region, new Set());
      region.items.push({ ...spot, kind: 'ward', id: 'ward', name: 'ward-stone', note: 'It hums against the shrine-curse.' });
    }
  } else {
    // The beast nests at the summit.
    const region = regions[8];
    const spot = freeFloor(rng, region, new Set());
    region.foes.push({
      glyph: 'B', name: 'Frostmaw Beast', hp: 26, maxHp: 26, dmg: 6,
      x: spot.x, y: spot.y,
    });
  }
  return { regions, rng };
}

// The tile under a point, '#' outside the map.
export function tileAt(region, x, y) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return '#';
  return region.tiles[y][x];
}

export function setTile(region, x, y, glyph) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return;
  region.tiles[y][x] = glyph;
}

// The foe standing on a tile, if any.
export function foeAt(region, x, y) {
  return region.foes.find((f) => f.x === x && f.y === y) || null;
}

// The item lying on a tile, if any.
export function itemAt(region, x, y) {
  return region.items.find((it) => it.x === x && it.y === y) || null;
}

// Walkable ground for the player, given the gear they carry.
export function walkable(region, x, y, gear) {
  const tile = tileAt(region, x, y);
  if (tile === '#' || tile === 'o' || tile === 'T' || tile === '~') return false;
  if (tile === '^' && !gear.includes('rope')) return false;
  return true;
}
