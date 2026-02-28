import { ExtractedParams } from '../ai/nlp.js';

export function generateMemoryGame(params: ExtractedParams): string {
  const { primaryColor, secondaryColor, backgroundColor, difficulty, title } = params;
  const gridSize = difficulty > 0.7 ? 6 : difficulty > 0.4 ? 4 : 4;
  const pairs = (gridSize * gridSize) / 2;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title} - Memory Match</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    background: ${backgroundColor}; display: flex; flex-direction: column;
    align-items: center; justify-content: center; min-height: 100vh;
    font-family: 'Segoe UI', system-ui, sans-serif; color: #fff;
  }
  h1 { font-size: 1.5rem; margin-bottom: 16px; color: ${primaryColor}; }
  .grid {
    display: grid; grid-template-columns: repeat(${gridSize}, 1fr);
    gap: 10px; max-width: 500px; width: 90%;
  }
  .card {
    aspect-ratio: 1; border-radius: 12px; cursor: pointer;
    position: relative; perspective: 600px;
    transition: transform 0.1s;
  }
  .card:hover { transform: scale(1.03); }
  .card-inner {
    width: 100%; height: 100%; position: relative;
    transition: transform 0.5s; transform-style: preserve-3d;
  }
  .card.flipped .card-inner { transform: rotateY(180deg); }
  .card.matched .card-inner { transform: rotateY(180deg); }
  .card-front, .card-back {
    position: absolute; width: 100%; height: 100%;
    backface-visibility: hidden; border-radius: 12px;
    display: flex; align-items: center; justify-content: center;
    font-size: 2rem;
  }
  .card-front {
    background: linear-gradient(135deg, ${primaryColor}44, ${primaryColor}22);
    border: 2px solid ${primaryColor}44;
  }
  .card-front::after { content: '?'; color: ${primaryColor}88; font-size: 2rem; }
  .card-back {
    background: linear-gradient(135deg, ${secondaryColor}33, ${primaryColor}33);
    border: 2px solid ${secondaryColor}66;
    transform: rotateY(180deg);
  }
  .card.matched .card-back {
    background: linear-gradient(135deg, ${secondaryColor}44, ${primaryColor}44);
    box-shadow: 0 0 20px ${secondaryColor}44;
  }
  .hud { display: flex; gap: 24px; margin: 16px 0; font-size: 1rem; }
  .hud span { color: ${secondaryColor}; }
  #overlay {
    position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
    background: ${backgroundColor}ee; padding: 32px 48px; border-radius: 16px;
    text-align: center; border: 2px solid ${primaryColor}66; z-index: 10;
    display: none;
  }
  #overlay h2 { font-size: 2rem; color: ${primaryColor}; margin-bottom: 8px; }
  #overlay p { color: #94a3b8; margin-bottom: 16px; }
  button {
    background: ${primaryColor}; color: #fff; border: none; padding: 10px 28px;
    border-radius: 8px; font-size: 1rem; cursor: pointer;
  }
  button:hover { transform: scale(1.05); }
</style>
</head>
<body>
<h1>${title}</h1>
<div class="hud">Moves: <span id="moves">0</span> &nbsp;|&nbsp; Pairs: <span id="pairs">0</span> / ${pairs}</div>
<div class="grid" id="grid"></div>
<div id="overlay"><h2>Memory Match</h2><p>Find all pairs!</p><button onclick="startGame()">Play</button></div>
<script>
const GRID = ${gridSize};
const PAIRS = ${pairs};
const emojis = ['🚀','🎮','⭐','🔥','💎','🎯','🎪','🌈','🎵','🍕','🌟','⚡','🎨','🏆','🎲','🌺','🦊','🐉'];

let cards, flipped, matched, moves, locked;

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function startGame() {
  document.getElementById('overlay').style.display = 'none';
  const selected = shuffle([...emojis]).slice(0, PAIRS);
  cards = shuffle([...selected, ...selected]);
  flipped = []; matched = new Set(); moves = 0; locked = false;
  document.getElementById('moves').textContent = '0';
  document.getElementById('pairs').textContent = '0';
  renderGrid();
}

function renderGrid() {
  const grid = document.getElementById('grid');
  grid.innerHTML = '';
  cards.forEach((emoji, i) => {
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = '<div class="card-inner"><div class="card-front"></div><div class="card-back">' + emoji + '</div></div>';
    card.addEventListener('click', () => flipCard(i, card));
    grid.appendChild(card);
  });
}

function flipCard(index, el) {
  if (locked || flipped.length >= 2 || flipped.includes(index) || matched.has(index)) return;
  el.classList.add('flipped');
  flipped.push(index);

  if (flipped.length === 2) {
    moves++;
    document.getElementById('moves').textContent = moves;
    locked = true;

    if (cards[flipped[0]] === cards[flipped[1]]) {
      matched.add(flipped[0]);
      matched.add(flipped[1]);
      document.querySelectorAll('.card')[flipped[0]].classList.add('matched');
      document.querySelectorAll('.card')[flipped[1]].classList.add('matched');
      document.getElementById('pairs').textContent = matched.size / 2;
      flipped = [];
      locked = false;

      if (matched.size === cards.length) {
        setTimeout(() => {
          const ov = document.getElementById('overlay');
          ov.innerHTML = '<h2>You Win!</h2><p>' + moves + ' moves</p><button onclick="startGame()">Play Again</button>';
          ov.style.display = 'block';
        }, 500);
      }
    } else {
      setTimeout(() => {
        document.querySelectorAll('.card')[flipped[0]].classList.remove('flipped');
        document.querySelectorAll('.card')[flipped[1]].classList.remove('flipped');
        flipped = [];
        locked = false;
      }, 800);
    }
  }
}

startGame();
</script>
</body>
</html>`;
}
