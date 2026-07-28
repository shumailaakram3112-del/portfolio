// ==================== Step 2: draw the snake ====================

// Grab the canvas element from the HTML and get its 2D "drawing pen"
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// The canvas is 400x400. We divide it into a grid of boxes.
// Each box is 20px, so we get a 20x20 grid (400 / 20 = 20).
const box = 20;

// The snake is just an array (list) of segments.
// Each segment is one grid square, described by its column (x) and row (y).
// Position values are in GRID units, not pixels — e.g. x: 10 means the 10th column.
// The first item in the array is the HEAD of the snake.
let snake = [
  { x: 10, y: 10 }, // head
  { x: 9, y: 10 },
  { x: 8, y: 10 },
];

// Draws one full frame: clears the canvas, then draws every snake segment.
function draw() {
  // Clear the whole canvas before redrawing (otherwise old frames pile up)
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Draw each segment as a filled square.
  // segment.x * box converts a grid column into an actual pixel position.
  snake.forEach((segment, index) => {
    ctx.fillStyle = index === 0 ? '#083b1a' : '#0d6b2f'; // head is darker than body
    ctx.fillRect(segment.x * box, segment.y * box, box, box);

    // A thin border between segments so we can see individual blocks
    ctx.strokeStyle = '#c7f0d8';
    ctx.strokeRect(segment.x * box, segment.y * box, box, box);
  });

  // Draw the food as a red square
  ctx.fillStyle = '#d1495b';
  ctx.fillRect(food.x * box, food.y * box, box, box);
}

// ==================== Step 4: food + score ====================

// How many boxes fit across the canvas (400 / 20 = 20). Used to pick
// random grid positions that stay inside the canvas.
const gridCount = canvas.width / box;

let score = 0;
const scoreEl = document.getElementById('score');

// Picks a random whole number from 0 up to (gridCount - 1).
function randomGridPosition() {
  return Math.floor(Math.random() * gridCount);
}

// Finds a random spot for the food that isn't currently under the snake.
// The "do...while" keeps re-rolling the random spot until it finds a free one.
function placeFood() {
  let spot;
  do {
    spot = { x: randomGridPosition(), y: randomGridPosition() };
  } while (snake.some((segment) => segment.x === spot.x && segment.y === spot.y));
  return spot;
}

let food = placeFood();

// ==================== Step 3: movement ====================

// Direction is also in grid units. {x: 1, y: 0} means "moving right"
// (one column right, zero rows down, each tick).
let direction = { x: 1, y: 0 };

// Listen for arrow key presses and change direction.
// The "if" checks stop the snake from reversing directly into itself —
// e.g. if you're moving right, you can't instantly flip to moving left.
document.addEventListener('keydown', (event) => {
  switch (event.key) {
    case 'ArrowUp':
      if (direction.y === 0) direction = { x: 0, y: -1 };
      break;
    case 'ArrowDown':
      if (direction.y === 0) direction = { x: 0, y: 1 };
      break;
    case 'ArrowLeft':
      if (direction.x === 0) direction = { x: -1, y: 0 };
      break;
    case 'ArrowRight':
      if (direction.x === 0) direction = { x: 1, y: 0 };
      break;
  }
});

// ==================== Step 5: collision detection ====================

// Returns true if moving to `head` would hit a wall or the snake's own body.
function isCollision(head) {
  // Wall collision: the head would land outside the 0..gridCount-1 grid
  const hitWall = head.x < 0 || head.x >= gridCount || head.y < 0 || head.y >= gridCount;

  // Self collision: the head lands exactly where a body segment already is
  const hitSelf = snake.some((segment) => segment.x === head.x && segment.y === head.y);

  return hitWall || hitSelf;
}

// Stops the game loop and reveals the "Game Over" panel.
function gameOver() {
  clearInterval(gameLoopInterval);
  document.getElementById('gameOverMessage').classList.remove('hidden');
}

// Moves the snake one step in the current direction.
function update() {
  // New head = old head position + current direction
  const head = { x: snake[0].x + direction.x, y: snake[0].y + direction.y };

  // Check BEFORE moving: would this position be a crash?
  if (isCollision(head)) {
    gameOver();
    return; // stop here — don't move into the wall/body
  }

  // Add the new head to the front of the array...
  snake.unshift(head);

  // Did the new head land exactly on the food?
  const ateFood = head.x === food.x && head.y === food.y;

  if (ateFood) {
    score++;
    scoreEl.textContent = score;
    updateHighScoreIfNeeded();
    adjustSpeed(); // speed up slightly every time you score
    food = placeFood(); // put a new piece of food somewhere else
    // Notice we do NOT pop the tail here — skipping that is what makes
    // the snake grow by one segment when it eats.
  } else {
    // No food eaten: remove the last segment so the snake just moves.
    snake.pop();
  }
}

// One "tick" of the game: move, then redraw.
function gameLoop() {
  update();
  draw();
}

// ==================== Step 8: speed increases with score ====================

const BASE_SPEED = 150; // ms between ticks at the very start (bigger = slower)
const MIN_SPEED = 60;   // never let it get faster than this — stays playable
const SPEED_STEP = 5;   // shave this many ms off per point scored

// Works out how fast the game should tick for a given score.
// Math.max stops it from ever going below MIN_SPEED.
function getSpeedForScore(currentScore) {
  return Math.max(MIN_SPEED, BASE_SPEED - currentScore * SPEED_STEP);
}

// setInterval can't have its delay changed once it's running — the only way
// to speed it up is to stop the old one and start a new one at a new delay.
function adjustSpeed() {
  clearInterval(gameLoopInterval);
  gameLoopInterval = setInterval(gameLoop, getSpeedForScore(score));
}

// This fixed-speed repeating tick is exactly how the original Nokia
// Snake felt — the snake doesn't glide, it steps. It starts at BASE_SPEED
// and gets a little faster each time adjustSpeed() runs.
let gameLoopInterval = setInterval(gameLoop, BASE_SPEED);

// ==================== Step 6: restart button ====================

const restartBtn = document.getElementById('restartBtn');
const gameOverMessageEl = document.getElementById('gameOverMessage');

// Puts every piece of game state back to how it was at the very start.
function resetGame() {
  snake = [
    { x: 10, y: 10 },
    { x: 9, y: 10 },
    { x: 8, y: 10 },
  ];
  direction = { x: 1, y: 0 };

  score = 0;
  scoreEl.textContent = score;

  food = placeFood();

  gameOverMessageEl.classList.add('hidden');

  // The old interval was stopped in gameOver(); start a fresh one at
  // BASE_SPEED (score is 0 again, so getSpeedForScore(0) === BASE_SPEED).
  adjustSpeed();
}

restartBtn.addEventListener('click', resetGame);

// ==================== Step 7: high score (localStorage) ====================

// localStorage only stores STRINGS, under a key of our choosing.
// It persists even after closing the browser or restarting the computer.
const HIGH_SCORE_KEY = 'nokiaSnakeHighScore';
const highScoreEl = document.getElementById('highScore');

// Read whatever was saved previously. localStorage.getItem returns:
//   - the saved string, if it exists
//   - null, if nothing was ever saved (e.g. first time playing)
// Number(null) is 0, and Number("7") is 7, so this line safely gives us
// either the saved high score or 0 as a starting point.
let highScore = Number(localStorage.getItem(HIGH_SCORE_KEY)) || 0;
highScoreEl.textContent = highScore;

// Call this whenever the score changes. If the current score beats the
// saved high score, update both the on-screen text AND localStorage.
function updateHighScoreIfNeeded() {
  if (score > highScore) {
    highScore = score;
    highScoreEl.textContent = highScore;
    // localStorage.setItem always converts the value to a string for us.
    localStorage.setItem(HIGH_SCORE_KEY, highScore);
  }
}
