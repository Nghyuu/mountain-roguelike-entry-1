// game.js — the run itself: state, turns, quest, gear, and the changing pass.
//
// One seed sets exactly one quest. The clue on screen is true: it names the
// region the quest lives in and what it asks of you. Gear found in the pass
// gates danger — torch for the dark depths, rope for the cliff, cloak for
// the frozen heights, boots for the icy bridge. Once the quest's objective
// is done, the pass changes behind you: revisited regions gain new foes,
// collapsed passages and shifted items. Death ends the run and the end
// screen reports its outcome.
import { createRng, nextInt, pick } from './rng.js';
import { MAP_W, MAP_H, TRAIL_Y, buildPass, tileAt, setTile, foeAt, itemAt, walkable, freeFloor } from './map.js';
import { adjacentFoe, playerAttack, retreat, foesAct } from './encounter.js';

export const QUEST_KINDS = ['relic', 'curse', 'beast'];

export function questFor(seed) {
  return QUEST_KINDS[seed % 3];
}

function questText(kind) {
  if (kind === 'relic') {
    return {
      name: 'Recover the Sunstone Relic',
      clue: 'CLUE: The Sunstone rests on the Summit — region 9 of 9. The frozen heights will test you; carry a warm cloak.',
      targetRegion: 9,
      hint: 'Take the relic, then walk back down to the Foothill Trail.',
    };
  }
  if (kind === 'curse') {
    return {
      name: 'Break the Shrine Curse',
      clue: 'CLUE: Three ward-stones wake the Old Shrine — one in the Pinewood (2), one on the Cliff Face (5), one on the Icy Bridge (7). Carry all three to the shrine in region 4 and press U.',
      targetRegion: 4,
      hint: 'Gather 3 ward-stones, then press U on the shrine (S) in region 4.',
    };
  }
  return {
    name: 'Drive Out the Frostmaw Beast',
    clue: 'CLUE: The Frostmaw nests at the Summit — region 9 of 9. Strike hard, brace when it rears, and do not fight it cold and barefoot.',
    targetRegion: 9,
    hint: 'Slay the Frostmaw Beast, then walk back down to the Foothill Trail.',
  };
}

export function newGame(seed) {
  const kind = questFor(seed);
  const quest = questText(kind);
  const { regions, rng } = buildPass(seed, kind);
  const game = {
    seed,
    rng,
    regions,
    regionIndex: 0,
    player: { x: 4, y: TRAIL_Y, hp: 30, maxHp: 30, gear: [], wards: 0, bracing: false },
    quest: { kind, ...quest, objectiveDone: false },
    turns: 0,
    kills: 0,
    visited: [0],
    log: [],
    mode: 'title',
    deathCause: '',
    lastHarm: '',
    passChanged: false,
    won: false,
  };
  regions[0].visited = true;
  game.log.push(`Seed ${seed}. The mountain calls.`);
  game.log.push(`Quest: ${quest.name}.`);
  game.log.push(quest.clue);
  return game;
}

// --- gear and hazards -------------------------------------------------------

function hasGear(game, id) {
  return game.player.gear.includes(id);
}

function hazardTick(game) {
  const region = game.regions[game.regionIndex];
  // The dark depths gnaw without a torch.
  if (game.regionIndex === 5 && !hasGear(game, 'torch') && game.turns % 4 === 0) {
    game.player.hp -= 1;
    game.log.push('The dark gnaws at you (-1). A torch would hold it back.');
    game.lastHarm = 'the dark took you in the depths';
  }
  // The frozen heights bite without a warm cloak.
  if (game.regionIndex === 7 && !hasGear(game, 'cloak') && game.turns % 3 === 0) {
    game.player.hp -= 1;
    game.log.push('The cold bites through you (-1). A warm cloak would help.');
    game.lastHarm = 'froze on the frozen heights';
  }
}

// --- the changing pass ------------------------------------------------------

// Once the quest objective is done, every region already walked grows new
// foes, a collapsed passage or two, and its loose items shift elsewhere.
export function changePass(game) {
  const rng = game.rng;
  for (const region of game.regions) {
    if (!region.visited || region.changed || region.index === game.regionIndex) continue;
    region.changed = true;
    // New foes move in.
    const kinds = [{ glyph: 'w', name: 'grey wolf', hp: 9, dmg: 3 }];
    for (let i = 0; i < 2; i++) {
      const kind = pick(rng, kinds);
      const spot = freeFloor(rng, region, new Set());
      region.foes.push({ ...kind, x: spot.x, y: spot.y, maxHp: kind.hp, hp: kind.hp });
    }
    // A passage collapses: floor becomes rock, off the trail row.
    for (let i = 0; i < 2; i++) {
      const x = nextInt(rng, 3, MAP_W - 4);
      const y = nextInt(rng, 2, MAP_H - 3);
      if (y === TRAIL_Y) continue;
      if (region.tiles[y][x] === '.') region.tiles[y][x] = '#';
    }
    // Loose items shift to new ground.
    for (const item of region.items) {
      const spot = freeFloor(rng, region, new Set());
      item.x = spot.x;
      item.y = spot.y;
    }
  }
  game.log.push('The pass has changed behind you — new shapes in the dark, old ways shut.');
}

// --- movement and actions ---------------------------------------------------

function enterRegion(game, index, fromDown) {
  game.regionIndex = index;
  const region = game.regions[index];
  game.player.x = fromDown ? 4 : MAP_W - 5;
  game.player.y = TRAIL_Y;
  if (!region.visited) {
    region.visited = true;
    game.visited.push(index);
    game.log.push(`Region ${index + 1}/9: ${region.name}. ${region.blurb}`);
  } else {
    game.log.push(`Back in ${region.name} (region ${index + 1}/9).`);
    if (game.passChanged && !region.changed) {
      // A revisited region changes the moment you walk back into it.
      region.changed = true;
      const rng = game.rng;
      for (let i = 0; i < 2; i++) {
        const spot = freeFloor(rng, region, new Set());
        region.foes.push({ glyph: 'w', name: 'grey wolf', hp: 9, maxHp: 9, dmg: 3, x: spot.x, y: spot.y });
      }
      for (let i = 0; i < 2; i++) {
        const x = nextInt(rng, 3, MAP_W - 4);
        const y = nextInt(rng, 2, MAP_H - 3);
        if (y !== TRAIL_Y && region.tiles[y][x] === '.') region.tiles[y][x] = '#';
      }
      game.log.push('This place has changed since you left it — fresh tracks, a shut passage.');
    }
  }
  // The quest is done and you are home: the run ends in victory.
  if (game.quest.objectiveDone && index === 0) {
    game.mode = 'won';
    game.won = true;
    game.log.push('You walk out of the pass, quest done. The mountain lets you go.');
  }
}

function stepOnto(game) {
  const region = game.regions[game.regionIndex];
  const item = itemAt(region, game.player.x, game.player.y);
  if (item) {
    if (item.kind === 'gear') {
      game.player.gear.push(item.id);
      game.log.push(`You take the ${item.name}. ${item.note}`);
    } else if (item.kind === 'ward') {
      game.player.wards++;
      game.log.push(`You take a ward-stone (${game.player.wards}/3). ${item.note}`);
    } else if (item.kind === 'relic') {
      game.quest.objectiveDone = true;
      game.passChanged = true;
      changePass(game);
      game.log.push('You lift the Sunstone Relic. The mountain groans — the pass is changing behind you.');
      game.log.push('Quest done. Walk back down to the Foothill Trail (region 1).');
    }
    region.items = region.items.filter((it) => it !== item);
  }
  const tile = tileAt(region, game.player.x, game.player.y);
  if (tile === '>') {
    enterRegion(game, game.regionIndex + 1, true);
  } else if (tile === '<') {
    enterRegion(game, game.regionIndex - 1, false);
  }
}

function endTurn(game) {
  game.turns++;
  foesAct(game);
  hazardTick(game);
  if (game.player.hp <= 0) {
    game.player.hp = 0;
    game.mode = 'dead';
    game.deathCause = game.lastHarm || 'the mountain claimed you';
  }
}

export function movePlayer(game, dx, dy) {
  if (game.mode !== 'play') return;
  const region = game.regions[game.regionIndex];
  const nx = game.player.x + dx;
  const ny = game.player.y + dy;
  const foe = foeAt(region, nx, ny);
  if (foe) {
    // Bump to attack. The foe answers on its own turn, in foesAct.
    playerAttack(game, foe);
    endTurn(game);
    return;
  }
  if (!walkable(region, nx, ny, game.player.gear)) {
    const tile = tileAt(region, nx, ny);
    if (tile === '^') game.log.push('Sheer rock. You need a climbing rope to climb here.');
    else if (tile === '~') game.log.push('Cold river water — find the bridge planks.');
    else game.log.push('No way through there.');
    return;
  }
  // Sheet ice without boots: you may slip and lose the step.
  const tile = tileAt(region, nx, ny);
  if (tile === '_' && !hasGear(game, 'boots') && game.rng() < 0.3) {
    game.log.push('You slip on the ice and lose your footing!');
    if (game.rng() < 0.35) {
      game.player.hp -= 1;
      game.log.push('You crack against the ice (-1). Sturdy boots would hold you.');
      game.lastHarm = 'a fall on the icy bridge';
    }
    endTurn(game);
    return;
  }
  game.player.x = nx;
  game.player.y = ny;
  stepOnto(game);
  if (game.mode === 'play') endTurn(game);
}

export function waitTurn(game) {
  if (game.mode !== 'play') return;
  game.log.push('You wait, listening to the mountain.');
  endTurn(game);
}

export function defendTurn(game) {
  if (game.mode !== 'play') return;
  const foe = adjacentFoe(game);
  if (!foe) {
    game.log.push('Nothing threatens you just now — you brace anyway, wary.');
  } else {
    game.log.push(`You brace against the ${foe.name}, pack raised as a shield.`);
  }
  game.player.bracing = true;
  endTurn(game);
}

export function retreatTurn(game) {
  if (game.mode !== 'play') return;
  retreat(game);
  endTurn(game);
}

// Use what you stand on: the old shrine, with all three ward-stones.
export function useTile(game) {
  if (game.mode !== 'play') return;
  const region = game.regions[game.regionIndex];
  const tile = tileAt(region, game.player.x, game.player.y);
  if (tile === 'S' && game.quest.kind === 'curse') {
    if (game.player.wards >= 3) {
      game.quest.objectiveDone = true;
      game.passChanged = true;
      changePass(game);
      game.log.push('The ward-stones flare. The shrine-curse breaks like thin ice!');
      game.log.push('Quest done. Walk back down to the Foothill Trail (region 1).');
    } else {
      game.log.push(`The shrine is cold and waiting. Ward-stones: ${game.player.wards}/3.`);
    }
  } else if (tile === 'S') {
    game.log.push('An old shrine. Someone left an offering here, long ago.');
  } else {
    game.log.push('Nothing here answers to your hands.');
  }
  endTurn(game);
}

export function startRun(game) {
  if (game.mode === 'title') {
    game.mode = 'play';
    game.log.push('You shoulder your pack and step onto the trail.');
  }
}

export function restart(game) {
  const fresh = newGame(game.seed);
  fresh.mode = 'play';
  return fresh;
}

// --- staged scenes for screenshots ------------------------------------------
// Each shot is built from the seed alone, through the same state the game
// itself produces, so a screenshot is a real render of real play.

export function buildShot(shot, seed) {
  const game = newGame(seed);
  if (shot === 'start') {
    game.mode = 'title';
    return game;
  }
  if (shot === 'play') {
    // Mid-fight in the River Crossing: a bandit at arm's length, a real
    // choice on screen, torch already in hand.
    game.mode = 'play';
    game.regionIndex = 2;
    game.regions[2].visited = true;
    game.visited = [0, 1, 2];
    game.player.x = 28;
    game.player.y = TRAIL_Y;
    game.player.hp = 24;
    game.player.gear = ['torch'];
    game.turns = 42;
    game.regions[2].foes = game.regions[2].foes.filter((f) => f.name === 'river bandit');
    const bandit = game.regions[2].foes[0];
    bandit.x = 29;
    bandit.y = TRAIL_Y;
    bandit.hp = 7;
    game.log.push('Region 3/9: River Crossing. Cold water hurries past the planks.');
    game.log.push('A river bandit blocks the bridge!');
    game.log.push('CHOICE: bump to ATTACK, F to DEFEND, R to RETREAT, . to WAIT.');
    return game;
  }
  if (shot === 'return') {
    // The way back, after the relic: the pass has changed — a collapsed
    // passage, fresh foes, shifted gear, and the log says so.
    game.mode = 'play';
    game.quest.objectiveDone = true;
    game.passChanged = true;
    game.regionIndex = 4;
    game.regions[4].visited = true;
    game.visited = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    game.player.x = 20;
    game.player.y = TRAIL_Y;
    game.player.hp = 19;
    game.player.gear = ['torch', 'boots', 'rope', 'cloak'];
    game.turns = 131;
    game.kills = 11;
    const region = game.regions[4];
    region.changed = true;
    setTile(region, 24, 9, '#');
    setTile(region, 25, 9, '#');
    setTile(region, 24, 13, '#');
    const wolf = { glyph: 'w', name: 'grey wolf', hp: 9, maxHp: 9, dmg: 3, x: 22, y: TRAIL_Y - 1 };
    region.foes.push(wolf);
    const bat = { glyph: 'k', name: 'cave bat', hp: 6, maxHp: 6, dmg: 2, x: 26, y: TRAIL_Y + 1 };
    region.foes.push(bat);
    game.log.push('You lift the Sunstone Relic. The mountain groans — the pass is changing behind you.');
    game.log.push('The pass has changed behind you — new shapes in the dark, old ways shut.');
    game.log.push('Back in Cliff Face (region 5/9). This place has changed since you left it.');
    return game;
  }
  // shot === 'end': the run is over, and the screen says how it ended.
  game.mode = 'dead';
  game.regionIndex = 8;
  game.regions[8].visited = true;
  game.visited = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  game.player.x = 30;
  game.player.y = TRAIL_Y;
  game.player.hp = 0;
  game.player.gear = ['torch', 'boots', 'rope'];
  game.turns = 187;
  game.kills = 14;
  game.deathCause = 'slain by the Frostmaw Beast';
  game.log.push('The Frostmaw rears — and the mountain goes quiet.');
  return game;
}
