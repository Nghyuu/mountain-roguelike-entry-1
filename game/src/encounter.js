// encounter.js — what happens when the pass pushes back.
//
// An ordinary encounter is a turn-based choice, not a dice roll you watch:
// bump into a foe to ATTACK, press D to DEFEND (brace: the next hit is
// halved and you may riposte), press R to RETREAT (break away, at the risk
// of a parting swipe), or press . to WAIT and let the foe come to you.
// Foes move toward the player and strike when adjacent; the choice you make
// changes how the fight ends, and whether it ends with you still standing.
import { die } from './rng.js';

// The foe standing next to the player, if any (checked in reading order).
export function adjacentFoe(game) {
  const region = game.regions[game.regionIndex];
  for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) {
    const foe = region.foes.find((f) => f.x === game.player.x + dx && f.y === game.player.y + dy);
    if (foe) return foe;
  }
  return null;
}

// Distance in steps between two points (Manhattan, good enough for a chase).
export function distance(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

// The player's attack: a solid swing, 3 damage plus a six-sided die.
export function playerAttack(game, foe) {
  const dmg = 3 + die(game.rng, 6);
  foe.hp -= dmg;
  game.log.push(`You strike the ${foe.name} for ${dmg}.`);
  if (foe.hp <= 0) {
    game.log.push(`The ${foe.name} falls.`);
    game.kills++;
    if (foe.name === 'Frostmaw Beast') {
      game.quest.objectiveDone = true;
      game.log.push('The Frostmaw is driven out! The pass shudders behind you.');
      game.passChanged = true;
    }
    return { dealt: dmg, killed: true };
  }
  return { dealt: dmg, killed: false };
}

// A foe's attack on the player. Bracing halves the blow; a braced player may
// riposte for half damage. Returns the damage actually taken.
export function foeAttack(game, foe) {
  let dmg = foe.dmg + die(game.rng, 3) - 1;
  if (game.player.bracing) {
    dmg = Math.max(1, Math.floor(dmg / 2));
    game.log.push(`You brace — the ${foe.name}'s blow lands soft for ${dmg}.`);
    game.player.bracing = false;
    if (game.rng() < 0.25) {
      const riposte = Math.max(1, Math.floor(dmg / 2));
      foe.hp -= riposte;
      game.log.push(`You riposte for ${riposte}!`);
      if (foe.hp <= 0) {
        game.log.push(`The ${foe.name} falls to your riposte.`);
        game.kills++;
        return { dealt: dmg, killed: true };
      }
    }
  } else {
    game.log.push(`The ${foe.name} hits you for ${dmg}.`);
  }
  game.player.hp -= dmg;
  game.lastHarm = `slain by a ${foe.name}`;
  return { dealt: dmg, killed: false };
}

// Retreat: step to the free tile farthest from the nearest adjacent foe.
// The foe may land a parting swipe (half damage) as you break away.
export function retreat(game) {
  const foe = adjacentFoe(game);
  if (!foe) {
    game.log.push('Nothing presses you here. You catch your breath.');
    return false;
  }
  const region = game.regions[game.regionIndex];
  let best = null;
  let bestScore = -1;
  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    const nx = game.player.x + dx;
    const ny = game.player.y + dy;
    if (!region.tiles[ny] || region.tiles[ny][nx] === undefined) continue;
    const tile = region.tiles[ny][nx];
    if (tile === '#' || tile === 'o' || tile === 'T' || tile === '~') continue;
    if (region.foes.some((f) => f.x === nx && f.y === ny)) continue;
    const score = distance(nx, ny, foe.x, foe.y);
    if (score > bestScore) {
      bestScore = score;
      best = { x: nx, y: ny };
    }
  }
  if (!best) {
    game.log.push('No way out — you brace instead.');
    game.player.bracing = true;
    return true;
  }
  game.player.x = best.x;
  game.player.y = best.y;
  game.log.push(`You fall back from the ${foe.name}.`);
  if (game.rng() < 0.5) {
    const swipe = Math.max(1, Math.floor((foe.dmg + 1) / 2));
    game.player.hp -= swipe;
    game.log.push(`A parting swipe catches you for ${swipe}.`);
    game.lastHarm = `cut down fleeing a ${foe.name}`;
  } else {
    game.log.push('You break clean away.');
  }
  return true;
}

// Every foe takes its turn: strike when adjacent, otherwise close in.
export function foesAct(game) {
  const region = game.regions[game.regionIndex];
  for (const foe of region.foes) {
    if (foe.hp <= 0) continue;
    if (game.player.hp <= 0) break;
    if (distance(foe.x, foe.y, game.player.x, game.player.y) === 1) {
      foeAttack(game, foe);
      continue;
    }
    if (distance(foe.x, foe.y, game.player.x, game.player.y) > 7) continue;
    // One step toward the player, preferring the axis with more ground to gain.
    const dx = Math.sign(game.player.x - foe.x);
    const dy = Math.sign(game.player.y - foe.y);
    const steps = Math.abs(game.player.x - foe.x) >= Math.abs(game.player.y - foe.y)
      ? [[dx, 0], [0, dy]]
      : [[0, dy], [dx, 0]];
    for (const [sx, sy] of steps) {
      const nx = foe.x + sx;
      const ny = foe.y + sy;
      if (nx === game.player.x && ny === game.player.y) break;
      const tile = region.tiles[ny] && region.tiles[ny][nx];
      if (tile === '#' || tile === 'o' || tile === 'T' || tile === '~' || tile === '^') break;
      if (region.foes.some((f) => f !== foe && f.x === nx && f.y === ny)) break;
      foe.x = nx;
      foe.y = ny;
      break;
    }
  }
  // The fallen are cleared after the round, so a counter-blow can still land.
  region.foes = region.foes.filter((f) => f.hp > 0);
}
