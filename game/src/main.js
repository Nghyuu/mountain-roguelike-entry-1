// main.js — the entry point: read the seed and the shot, wire the keys,
// and draw the game. No build step, no network, plain ES modules.
//
// Play it: arrows or WASD to move (bump a foe to attack), F to defend,
// R to retreat, . to wait, U to use the shrine, Enter to start or restart.
//
// Screenshots: ?shot=start|play|return|end&seed=N renders a staged scene
// deterministically from the seed alone — the same code real play runs.
import { newGame, buildShot, movePlayer, waitTurn, defendTurn, retreatTurn, useTile, startRun, restart } from './game.js';
import { drawGame } from './render.js';

const canvas = document.getElementById('screen');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const seed = Math.max(1, parseInt(params.get('seed') || '1', 10) || 1);
const shot = params.get('shot');

let game = shot ? buildShot(shot, seed) : newGame(seed);
// Left on the window for testing and for the curious: the live game state.
window.__game = game;

function render() {
  window.__game = game;
  drawGame(ctx, game);
}

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0],
};

document.addEventListener('keydown', (event) => {
  const key = event.key;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(key)) {
    event.preventDefault();
  }
  if (game.mode === 'title') {
    startRun(game);
    render();
    return;
  }
  if (game.mode === 'dead' || game.mode === 'won') {
    if (key === 'Enter') {
      game = restart(game);
      render();
    }
    return;
  }
  if (key === 'Enter') return;
  if (key === '.') {
    waitTurn(game);
  } else if (key === 'f' || key === 'F') {
    defendTurn(game);
  } else if (key === 'r' || key === 'R') {
    retreatTurn(game);
  } else if (key === 'u' || key === 'U') {
    useTile(game);
  } else if (MOVES[key]) {
    const [dx, dy] = MOVES[key];
    movePlayer(game, dx, dy);
  }
  render();
});

render();
