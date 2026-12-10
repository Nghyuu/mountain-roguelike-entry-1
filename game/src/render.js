// render.js — everything the player sees, drawn on one canvas.
//
// Layout (1280x720): a top bar with seed, region, HP and turns; the ASCII
// map on the left; a side panel on the right with the quest, the true clue,
// the gear carried and the log; an encounter box whenever a foe stands next
// to the player. The title and the end screens are overlays on the same
// canvas, so a screenshot always shows the whole game at a glance.
import { MAP_W, MAP_H, tileAt } from './map.js';
import { adjacentFoe } from './encounter.js';

const W = 1280;
const H = 720;
const FONT = '16px "DejaVu Sans Mono", "Liberation Mono", monospace';
const CHAR_W = 10;
const CHAR_H = 20;
const MAP_X = 24;
const MAP_Y = 68;
const PANEL_X = 700;
const PANEL_W = 556;

const COLORS = {
  bg: '#0b0e13',
  panel: '#12161d',
  border: '#2e3a47',
  text: '#d7dde6',
  dim: '#7d8a99',
  bright: '#ffd75e',
  hp: '#e5484d',
  hpOk: '#46a758',
  wall: '#8a94a6',
  floor: '#5a6b7d',
  grass: '#4c7a5a',
  tree: '#4caf7d',
  water: '#4aa3c7',
  bridge: '#c9a227',
  ice: '#a8d8ea',
  climb: '#d08a4e',
  shrine: '#c98ae0',
  exit: '#7ee081',
  item: '#ffd75e',
  foe: '#ff6b5e',
  beast: '#ff3b30',
  quest: '#ff9de2',
  dark: '#05070a',
};

const TILE_COLORS = {
  '#': COLORS.wall,
  '.': COLORS.floor,
  ',': COLORS.grass,
  o: COLORS.wall,
  T: COLORS.tree,
  '~': COLORS.water,
  '=': COLORS.bridge,
  '^': COLORS.climb,
  _: COLORS.ice,
  S: COLORS.shrine,
  '>': COLORS.exit,
  '<': COLORS.exit,
};

function box(ctx, x, y, w, h, title) {
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = COLORS.border;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  if (title) {
    ctx.fillStyle = COLORS.bright;
    ctx.font = 'bold 13px "DejaVu Sans Mono", monospace';
    ctx.fillText(title, x + 10, y + 18);
    ctx.strokeStyle = COLORS.border;
    ctx.beginPath();
    ctx.moveTo(x + 8, y + 26);
    ctx.lineTo(x + w - 8, y + 26);
    ctx.stroke();
  }
}

// Wrap text to a pixel width, keeping words whole.
function wrap(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawMap(ctx, game) {
  const region = game.regions[game.regionIndex];
  const dark = game.regionIndex === 5 && !game.player.gear.includes('torch');
  ctx.font = FONT;
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const px = MAP_X + x * CHAR_W;
      const py = MAP_Y + y * CHAR_H;
      const glyph = tileAt(region, x, y);
      const dist = Math.abs(x - game.player.x) + Math.abs(y - game.player.y);
      if (dark && dist > 3 && !(x === game.player.x && y === game.player.y)) {
        ctx.fillStyle = COLORS.dark;
        ctx.fillText(' ', px, py + 15);
        continue;
      }
      ctx.fillStyle = TILE_COLORS[glyph] || COLORS.floor;
      ctx.fillText(glyph, px, py + 15);
    }
  }
  // Items on the ground.
  for (const item of region.items) {
    const dist = Math.abs(item.x - game.player.x) + Math.abs(item.y - game.player.y);
    if (dark && dist > 3) continue;
    ctx.fillStyle = item.kind === 'relic' ? COLORS.quest : COLORS.item;
    ctx.fillText(item.kind === 'relic' ? '%' : item.kind === 'ward' ? '+' : '*', MAP_X + item.x * CHAR_W, MAP_Y + item.y * CHAR_H + 15);
  }
  // Foes.
  for (const foe of region.foes) {
    const dist = Math.abs(foe.x - game.player.x) + Math.abs(foe.y - game.player.y);
    if (dark && dist > 3) continue;
    ctx.fillStyle = foe.name === 'Frostmaw Beast' ? COLORS.beast : COLORS.foe;
    ctx.font = 'bold ' + FONT;
    ctx.fillText(foe.glyph, MAP_X + foe.x * CHAR_W, MAP_Y + foe.y * CHAR_H + 15);
    ctx.font = FONT;
  }
  // The adventurer.
  ctx.fillStyle = COLORS.bright;
  ctx.font = 'bold ' + FONT;
  ctx.fillText('@', MAP_X + game.player.x * CHAR_W, MAP_Y + game.player.y * CHAR_H + 15);
  ctx.font = FONT;
  // Region name under the map.
  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 14px "DejaVu Sans Mono", monospace';
  const label = `${region.name} — region ${game.regionIndex + 1} of 9${region.changed ? '  [THE PASS HAS CHANGED HERE]' : ''}`;
  ctx.fillText(label, MAP_X, MAP_Y + MAP_H * CHAR_H + 24);
  ctx.fillStyle = COLORS.dim;
  ctx.font = '13px "DejaVu Sans Mono", monospace';
  ctx.fillText(region.blurb, MAP_X, MAP_Y + MAP_H * CHAR_H + 44);
}

function drawTopBar(ctx, game) {
  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 20px "DejaVu Sans Mono", monospace';
  ctx.fillText('WHEN THE MOUNTAIN CALLS', 24, 34);
  ctx.font = '14px "DejaVu Sans Mono", monospace';
  ctx.fillStyle = COLORS.dim;
  ctx.fillText(`seed ${game.seed}`, 560, 32);
  ctx.fillStyle = COLORS.text;
  ctx.fillText(`REGION ${game.regionIndex + 1}/9`, 660, 32);
  // HP bar.
  const hpW = 150;
  const hpX = 800;
  ctx.fillStyle = '#3a2024';
  ctx.fillRect(hpX, 20, hpW, 14);
  ctx.fillStyle = game.player.hp > 10 ? COLORS.hpOk : COLORS.hp;
  ctx.fillRect(hpX, 20, Math.max(0, hpW * (game.player.hp / game.player.maxHp)), 14);
  ctx.fillStyle = COLORS.text;
  ctx.fillText(`HP ${game.player.hp}/${game.player.maxHp}`, hpX + hpW + 10, 32);
  ctx.fillText(`TURNS ${game.turns}`, 1120, 32);
  ctx.strokeStyle = COLORS.border;
  ctx.beginPath();
  ctx.moveTo(24, 48);
  ctx.lineTo(W - 24, 48);
  ctx.stroke();
}

function drawSidePanel(ctx, game) {
  let y = MAP_Y;
  // Quest.
  box(ctx, PANEL_X, y, PANEL_W, 108, 'QUEST');
  ctx.font = '14px "DejaVu Sans Mono", monospace';
  ctx.fillStyle = COLORS.quest;
  const qLines = wrap(ctx, game.quest.name, PANEL_W - 24);
  qLines.forEach((line, i) => ctx.fillText(line, PANEL_X + 12, y + 46 + i * 18));
  ctx.fillStyle = COLORS.text;
  const status = game.quest.objectiveDone
    ? 'DONE — walk back to the Foothill Trail (region 1).'
    : game.quest.hint;
  wrap(ctx, status, PANEL_W - 24).forEach((line, i) => ctx.fillText(line, PANEL_X + 12, y + 46 + qLines.length * 18 + i * 18));
  y += 120;
  // Clue.
  box(ctx, PANEL_X, y, PANEL_W, 108, 'CLUE — TRUE, READ IT WELL');
  ctx.font = '13px "DejaVu Sans Mono", monospace';
  ctx.fillStyle = COLORS.text;
  wrap(ctx, game.quest.clue, PANEL_W - 24).forEach((line, i) => ctx.fillText(line, PANEL_X + 12, y + 46 + i * 17));
  y += 120;
  // Gear.
  box(ctx, PANEL_X, y, PANEL_W, 84, 'GEAR CARRIED');
  ctx.font = '14px "DejaVu Sans Mono", monospace';
  const gearNames = { torch: 'torch', boots: 'sturdy boots', rope: 'climbing rope', cloak: 'warm cloak' };
  const carried = game.player.gear.map((g) => gearNames[g] || g);
  ctx.fillStyle = carried.length ? COLORS.bright : COLORS.dim;
  ctx.fillText(carried.length ? carried.join('  ·  ') : 'empty pack — the pass provides', PANEL_X + 12, y + 50);
  if (game.quest.kind === 'curse') {
    ctx.fillStyle = COLORS.text;
    ctx.fillText(`ward-stones: ${game.player.wards}/3`, PANEL_X + 12, y + 70);
  }
  y += 96;
  // Encounter box: the tactical choice, whenever a foe is next to you.
  const foe = adjacentFoe(game);
  if (foe && game.mode === 'play') {
    box(ctx, PANEL_X, y, PANEL_W, 118, 'ENCOUNTER — CHOOSE');
    ctx.font = 'bold 14px "DejaVu Sans Mono", monospace';
    ctx.fillStyle = COLORS.foe;
    ctx.fillText(`${foe.name}  (HP ${foe.hp}/${foe.maxHp})`, PANEL_X + 12, y + 48);
    ctx.font = '13px "DejaVu Sans Mono", monospace';
    ctx.fillStyle = COLORS.text;
    ctx.fillText('BUMP: attack    F: defend (halve the blow)', PANEL_X + 12, y + 70);
    ctx.fillText('R: retreat      .: wait and let it come', PANEL_X + 12, y + 90);
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('Defend may riposte. Retreat may take a parting swipe.', PANEL_X + 12, y + 108);
    y += 130;
  }
  // Log: wrap every entry, then show only the newest rows that fit the box.
  const logH = H - 56 - y - 8;
  if (logH > 60) {
    box(ctx, PANEL_X, y, PANEL_W, logH, 'THE PASS SPEAKS');
    ctx.font = '13px "DejaVu Sans Mono", monospace';
    ctx.fillStyle = COLORS.text;
    const maxRows = Math.max(1, Math.floor((logH - 36) / 17));
    const rows = [];
    for (const line of game.log) {
      for (const part of wrap(ctx, line, PANEL_W - 24)) rows.push(part);
    }
    rows.slice(-maxRows).forEach((row, i) => ctx.fillText(row, PANEL_X + 12, y + 46 + i * 17));
  }
}

function drawBottomBar(ctx, game) {
  const y = MAP_Y + MAP_H * CHAR_H + 66;
  ctx.fillStyle = COLORS.dim;
  ctx.font = '13px "DejaVu Sans Mono", monospace';
  ctx.fillText('MOVE: arrows / WASD    BUMP: attack    F: defend    R: retreat', MAP_X, y);
  ctx.fillText('.: wait    U: use shrine', MAP_X, y + 20);
  ctx.fillText('Original ASCII roguelike — all art drawn in code. No itch.io assets used.', MAP_X, y + 40);
  ctx.fillText(`kills ${game.kills}   regions visited ${game.visited.length}/9`, MAP_X, y + 60);
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(5, 7, 10, 0.82)';
  ctx.fillRect(0, 0, W, H);
  const bw = 760;
  const bh = 380;
  const bx = (W - bw) / 2;
  const by = (H - bh) / 2 - 20;
  box(ctx, bx, by, bw, bh, '');
  ctx.fillStyle = COLORS.bright;
  ctx.font = 'bold 34px "DejaVu Sans Mono", monospace';
  ctx.fillText('WHEN THE MOUNTAIN CALLS', bx + 40, by + 70);
  ctx.fillStyle = COLORS.text;
  ctx.font = '16px "DejaVu Sans Mono", monospace';
  ctx.fillText('An ASCII roguelike in nine seeded regions.', bx + 40, by + 108);
  ctx.fillStyle = COLORS.quest;
  ctx.fillText(`Quest: ${game.quest.name}`, bx + 40, by + 142);
  ctx.fillStyle = COLORS.text;
  ctx.font = '13px "DejaVu Sans Mono", monospace';
  wrap(ctx, game.quest.clue, bw - 80).forEach((line, i) => ctx.fillText(line, bx + 40, by + 168 + i * 18));
  ctx.fillStyle = COLORS.dim;
  ctx.fillText(`Seed ${game.seed} — one @, nine regions, one quest, no way back but through.`, bx + 40, by + 240);
  ctx.fillStyle = COLORS.bright;
  ctx.font = 'bold 16px "DejaVu Sans Mono", monospace';
  ctx.fillText('Press ENTER or any arrow key to begin.', bx + 40, by + 300);
  ctx.fillStyle = COLORS.dim;
  ctx.font = '12px "DejaVu Sans Mono", monospace';
  ctx.fillText('Original work — all art drawn in code as ASCII. No itch.io assets used.', bx + 40, by + 340);
}

function drawEnd(ctx, game) {
  ctx.fillStyle = 'rgba(5, 7, 10, 0.88)';
  ctx.fillRect(0, 0, W, H);
  const bw = 780;
  const bh = 400;
  const bx = (W - bw) / 2;
  const by = (H - bh) / 2 - 10;
  box(ctx, bx, by, bw, bh, '');
  const won = game.mode === 'won';
  ctx.fillStyle = won ? COLORS.hpOk : COLORS.hp;
  ctx.font = 'bold 32px "DejaVu Sans Mono", monospace';
  ctx.fillText(won ? 'THE MOUNTAIN LETS YOU GO' : 'THE RUN ENDS', bx + 40, by + 66);
  ctx.fillStyle = COLORS.text;
  ctx.font = '16px "DejaVu Sans Mono", monospace';
  ctx.fillText(won ? 'Quest complete. You walk out of the pass alive.' : `You died — ${game.deathCause}.`, bx + 40, by + 104);
  ctx.font = '14px "DejaVu Sans Mono", monospace';
  const rows = [
    `Seed: ${game.seed}`,
    `Quest: ${game.quest.name} — ${game.quest.objectiveDone ? 'objective done' : 'left unfinished'}`,
    `Turns: ${game.turns}    Kills: ${game.kills}`,
    `Regions visited: ${game.visited.length} of 9`,
    `Gear carried: ${game.player.gear.length ? game.player.gear.join(', ') : 'none'}`,
  ];
  rows.forEach((row, i) => ctx.fillText(row, bx + 40, by + 146 + i * 26));
  ctx.fillStyle = COLORS.dim;
  ctx.font = '13px "DejaVu Sans Mono", monospace';
  ctx.fillText('Press ENTER for a new run on the same seed.', bx + 40, by + 320);
  ctx.fillText('Original ASCII roguelike — all art drawn in code. No itch.io assets used.', bx + 40, by + 352);
}

export function drawGame(ctx, game) {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, H);
  drawTopBar(ctx, game);
  drawMap(ctx, game);
  drawSidePanel(ctx, game);
  drawBottomBar(ctx, game);
  if (game.mode === 'title') drawTitle(ctx, game);
  if (game.mode === 'dead' || game.mode === 'won') drawEnd(ctx, game);
}
