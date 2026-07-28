// ==================== Step 2: draw the ground + dinosaur ====================

// Grab the canvas and its 2D "drawing pen"
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// The y-coordinate (pixels from the top) where the ground line sits.
// Everything standing "on the ground" has its bottom edge at this line.
const GROUND_Y = 160;

// The classic Chrome dino game is entirely monochrome — the dino, the
// cacti, the birds, and the ground are all this exact same gray, on the
// canvas's off-white background. INK_COLOR is used for every shape;
// SKY_COLOR (matching the canvas background) is used to "punch" a light
// colored eye hole into the dark dino silhouette.
const INK_COLOR = '#535353';
const SKY_COLOR = '#f7f7f7';

// The dinosaur's fixed horizontal position and its size while standing.
// Note: the dino never actually moves left/right — in a runner game like
// this, the WORLD (ground + obstacles) moves left instead. That's what
// creates the illusion of running.
const DINO_X = 50;
const STAND_WIDTH = 44;
const STAND_HEIGHT = 47;

// The dino's state. y is the TOP of its box, calculated so the BOTTOM
// (y + height) lands exactly on GROUND_Y.
let dino = {
  x: DINO_X,
  y: GROUND_Y - STAND_HEIGHT,
  width: STAND_WIDTH,
  height: STAND_HEIGHT,
};

// Draws one full frame: clears the canvas, then draws the ground, the
// dino, and every obstacle. The actual shapes are built further down, in
// the "pixel-art sprites" section, once all the state they depend on
// (isJumping, isDucking, runFrame, groundOffset...) exists.
function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGround();
  drawDino();
  drawObstacles();
}

// ==================== Step 3: gravity + jump ====================

// How much the dino's downward speed increases every single frame.
// Bigger number = falls faster = feels "heavier".
const GRAVITY = 0.6;

// The instant upward speed applied the moment you jump. Negative because
// in canvas coordinates, smaller/negative y = further UP the screen.
const JUMP_FORCE = -11;

// The dino's current vertical speed. Positive = falling, negative = rising.
let velocityY = 0;

// True while the dino is in the air (jumping or falling), so we know
// not to allow a second jump before landing again.
let isJumping = false;

// Physics update, run once per frame before drawing.
function update() {
  // Gravity: constantly accelerate downward.
  velocityY += GRAVITY;
  dino.y += velocityY;

  // The y position where the dino's bottom edge touches the ground.
  const groundLevelY = GROUND_Y - dino.height;

  // If the dino has reached (or passed) the ground, snap it back onto
  // the ground exactly and stop falling — otherwise gravity would keep
  // pulling it below the floor forever.
  if (dino.y > groundLevelY) {
    dino.y = groundLevelY;
    velocityY = 0;
    isJumping = false;
  }
}

// Starts a jump, but only if the dino is currently standing on the ground
// (this is what stops mid-air / double jumping). We also skip it while
// ducking, to keep jump + duck from fighting over the dino's size at once.
function jump() {
  if (!isJumping && !isDucking) {
    velocityY = JUMP_FORCE;
    isJumping = true;
  }
}

// Space and ArrowUp both trigger a jump.
document.addEventListener('keydown', (event) => {
  if (event.code === 'Space' || event.key === 'ArrowUp') {
    event.preventDefault(); // stops Space from scrolling the page
    jump();
  }
});

// ==================== Step 4: ducking ====================

// The dino's size while ducking: shorter, and a bit wider — matches how
// the real Chrome dino looks when it ducks.
const DUCK_WIDTH = 59;
const DUCK_HEIGHT = 25;

let isDucking = false;

// Resizes the dino and keeps its feet on the ground line after resizing.
function setDucking(shouldDuck) {
  // Only allow ducking while standing on the ground — no mid-air duck for now.
  if (isJumping) return;

  isDucking = shouldDuck;
  dino.width = shouldDuck ? DUCK_WIDTH : STAND_WIDTH;
  dino.height = shouldDuck ? DUCK_HEIGHT : STAND_HEIGHT;

  // Changing height moves where the TOP of the box is; recalculate it so
  // the BOTTOM still lines up with GROUND_Y.
  dino.y = GROUND_Y - dino.height;
}

// Start ducking when ↓ is pressed down...
document.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    setDucking(true);
  }
});

// ...and stand back up as soon as ↓ is released.
document.addEventListener('keyup', (event) => {
  if (event.key === 'ArrowDown') {
    setDucking(false);
  }
});

// ==================== Step 5: cactus obstacles ====================

// How fast the whole world scrolls left, in pixels per frame.
// We'll make this grow over time in a later step (increasing difficulty).
const INITIAL_GAME_SPEED = 6;
let gameSpeed = INITIAL_GAME_SPEED;

// A couple of cactus sizes, picked randomly, just for visual variety.
// "shape" controls how drawCactus() renders it later: 'small' is a plain
// stalk, 'big' gets side arms like a classic saguaro silhouette.
const CACTUS_VARIANTS = [
  { width: 14, height: 35, shape: 'small' },
  { width: 24, height: 46, shape: 'big' },
];

// Every obstacle (cacti now, birds later in Step 6) lives in this array.
// Each obstacle is { x, y, width, height, type }.
let obstacles = [];

// Counts frames since the last obstacle spawned.
let framesSinceLastObstacle = 0;
let obstacleInterval = randomObstacleInterval();

// Random gap (in frames) until the next obstacle — roughly 1–2.5 seconds
// at 60fps. Using a range instead of a fixed number keeps spacing
// unpredictable, like the real game.
function randomObstacleInterval() {
  return 60 + Math.random() * 90;
}

// How many cacti to place together in one cluster. Weighted so single
// cacti are the most common, with pairs and triples showing up less
// often — matching the real game's mix instead of always spawning one.
function randomCactusGroupSize() {
  const roll = Math.random();
  if (roll < 0.5) return 1;
  if (roll < 0.8) return 2;
  return 3;
}

// Places a whole cluster of 1-3 cacti side by side, each a random
// variant, with a small gap between them so they read as a "bundle"
// rather than one fused shape.
function spawnCactus() {
  const groupSize = randomCactusGroupSize();
  let nextX = canvas.width; // start just off the right edge, out of view

  for (let i = 0; i < groupSize; i++) {
    const variant = CACTUS_VARIANTS[Math.floor(Math.random() * CACTUS_VARIANTS.length)];
    obstacles.push({
      x: nextX,
      y: GROUND_Y - variant.height,
      width: variant.width,
      height: variant.height,
      type: 'cactus',
      shape: variant.shape,
    });
    nextX += variant.width + 4; // small gap before the next cactus in the bundle
  }
}

// ==================== Step 6: bird obstacles ====================

const BIRD_WIDTH = 34;
const BIRD_HEIGHT = 24;

// Three possible flight heights (the TOP y of the bird's box), chosen so
// each one demands a different reaction from the player:
const BIRD_Y_OPTIONS = [
  GROUND_Y - BIRD_HEIGHT - 5,  // low: almost on the ground — must jump
  GROUND_Y - BIRD_HEIGHT - 30, // medium: chest height — must duck
  GROUND_Y - BIRD_HEIGHT - 65, // high: above a standing dino's head — safe either way
];

function spawnBird() {
  const y = BIRD_Y_OPTIONS[Math.floor(Math.random() * BIRD_Y_OPTIONS.length)];
  obstacles.push({
    x: canvas.width,
    y,
    width: BIRD_WIDTH,
    height: BIRD_HEIGHT,
    type: 'bird',
  });
}

// Randomly picks which kind of obstacle to spawn next.
function spawnObstacle() {
  const isBird = Math.random() < 0.35; // roughly 1 in 3 obstacles is a bird
  if (isBird) {
    spawnBird();
  } else {
    spawnCactus();
  }
}

// Moves every obstacle left, drops any that have scrolled fully off the
// left edge, and spawns a new one once enough frames have passed.
function updateObstacles() {
  framesSinceLastObstacle++;
  if (framesSinceLastObstacle >= obstacleInterval) {
    spawnObstacle();
    framesSinceLastObstacle = 0;
    obstacleInterval = randomObstacleInterval();
  }

  obstacles.forEach((obstacle) => {
    obstacle.x -= gameSpeed;
  });

  // Array.filter keeps only the obstacles that are still at least
  // partly on-screen; anything fully past the left edge is dropped.
  obstacles = obstacles.filter((obstacle) => obstacle.x + obstacle.width > 0);
}

// ==================== Step 7: collision detection + game over ====================

let isGameOver = false;
const gameOverMessageEl = document.getElementById('gameOverMessage');

// Standard rectangle-overlap ("AABB") test: two boxes are colliding if
// they overlap on BOTH the x-axis AND the y-axis at the same time.
function isColliding(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

// True if the dino's current box overlaps any obstacle's box.
function checkCollisions() {
  return obstacles.some((obstacle) => isColliding(dino, obstacle));
}

// Stops the game loop from scheduling any further frames and reveals
// the Game Over panel.
function gameOver() {
  isGameOver = true;
  gameOverMessageEl.classList.remove('hidden');
}

// ==================== Step 8: score + increasing speed ====================

let score = 0;
const scoreEl = document.getElementById('score');

// The fastest gameSpeed is allowed to ramp up to — without a cap, the
// game would eventually become impossible to react to.
const MAX_SPEED = 13;

// How much gameSpeed increases every single frame. Tiny on purpose —
// spread over thousands of frames, it adds up to a gradual ramp rather
// than a sudden jump.
const SPEED_INCREMENT = 0.001;

// Runs every frame: grows the score based on current speed (faster runs
// earn points quicker, just like the real game), and nudges gameSpeed up.
function updateScore() {
  score += gameSpeed * 0.1;
  scoreEl.textContent = Math.floor(score);
  updateHighScoreIfNeeded();

  if (gameSpeed < MAX_SPEED) {
    gameSpeed += SPEED_INCREMENT;
  }
}

// ==================== Step 9: high score (localStorage) ====================

// Same pattern as the Snake game: localStorage only stores strings, and
// persists even after closing the browser entirely.
const HIGH_SCORE_KEY = 'dinoHighScore';
const highScoreEl = document.getElementById('highScore');

// Number(null) is 0, so this safely gives 0 on the very first-ever play.
let highScore = Number(localStorage.getItem(HIGH_SCORE_KEY)) || 0;
highScoreEl.textContent = highScore;

// Checked every frame — if the current (whole-number) score beats the
// saved high score, update both the on-screen text and localStorage.
function updateHighScoreIfNeeded() {
  const currentScore = Math.floor(score);
  if (currentScore > highScore) {
    highScore = currentScore;
    highScoreEl.textContent = highScore;
    localStorage.setItem(HIGH_SCORE_KEY, highScore);
  }
}

// ==================== Step 12: pixel-art sprites + running animation ====================
// Everything below builds the actual look of the game: a blocky T-Rex
// silhouette with alternating legs (so it visibly runs), a saguaro-style
// cactus, a wing-flapping bird, and a dashed ground line that scrolls by.
// None of this touches hitboxes/physics — dino.width/height (used for
// collision) are unchanged; these functions just decide what pixels to
// paint inside those same boxes.

// Counts frames for timing the leg/wing animations, independent of
// physics — running legs should swap at a steady real-world pace, not
// based on gameSpeed or score.
let animationTimer = 0;

// Which running-leg pose is currently showing: 0 or 1. Swapping this
// back and forth every few frames is literally what makes the dino
// "run" instead of standing still.
let runFrame = 0;
const RUN_FRAME_INTERVAL = 6; // frames between leg swaps (~10x/sec at 60fps)

// Same idea, but for the bird's wings.
let wingFrame = 0;
const WING_FRAME_INTERVAL = 10;

function updateAnimation() {
  animationTimer++;
  if (animationTimer % RUN_FRAME_INTERVAL === 0) {
    runFrame = runFrame === 0 ? 1 : 0;
  }
  if (animationTimer % WING_FRAME_INTERVAL === 0) {
    wingFrame = wingFrame === 0 ? 1 : 0;
  }
}

// How far the ground's dash pattern has scrolled, and the spacing
// between dashes. This is what makes the ground itself look like it's
// racing past, reinforcing the running motion.
let groundOffset = 0;
const GROUND_DASH_GAP = 40;

function updateGround() {
  groundOffset -= gameSpeed;
  // Once a dash has scrolled past one full gap, wrap it back — this
  // keeps the number staying small forever instead of drifting to
  // huge negative values, while looking perfectly continuous.
  if (groundOffset <= -GROUND_DASH_GAP) {
    groundOffset += GROUND_DASH_GAP;
  }
}

function drawGround() {
  ctx.strokeStyle = INK_COLOR;

  // The main ground line
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.lineTo(canvas.width, GROUND_Y);
  ctx.stroke();

  // Short dash marks just below it, scrolling left with groundOffset
  for (let x = groundOffset; x < canvas.width; x += GROUND_DASH_GAP) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y + 5);
    ctx.lineTo(x + 14, GROUND_Y + 5);
    ctx.stroke();
  }
}

// Picks which pose to draw based on the dino's current state.
function drawDino() {
  if (isDucking) {
    drawDinoDucking();
  } else if (isJumping) {
    drawDinoJumping();
  } else {
    drawDinoRunning();
  }
}

// The body/head/tail/arm are identical across the standing poses
// (running and jumping) — only the legs differ — so this one helper
// draws that shared upper silhouette. Built from several small blocks
// instead of one big rectangle each, so it actually reads as a tail,
// a raised back, and a head with an open jaw, instead of one blob.
function drawDinoUpperBody(x, y) {
  ctx.fillStyle = INK_COLOR;

  // Tail: two stacked blocks, thinner toward the tip, so it tapers
  // instead of looking like a square nub.
  ctx.fillRect(x + 4, y + 16, 8, 10); // thicker base, near the body
  ctx.fillRect(x, y + 20, 6, 6);      // thin tip at the very back

  // Body: a stepped-up back gives it a rounded/hunched silhouette
  // instead of one flat-topped block.
  ctx.fillRect(x + 10, y + 16, 22, 16); // main torso
  ctx.fillRect(x + 16, y + 12, 14, 6);  // raised shoulder/back hump

  // Neck: fills the throat gap between the torso and the head
  ctx.fillRect(x + 22, y + 10, 6, 8);

  // Head, with a small brow bump on top
  ctx.fillRect(x + 26, y + 2, 16, 14);
  ctx.fillRect(x + 30, y, 8, 4);

  // Small forward-pointing arm
  ctx.fillRect(x + 20, y + 26, 7, 4);

  // Eye and open-jaw notch, both punched out of the dark head using the
  // background color — the jaw gap is what gives it that classic
  // T-Rex "open mouth" profile instead of a smooth block head.
  ctx.fillStyle = SKY_COLOR;
  ctx.fillRect(x + 32, y + 5, 3, 3);  // eye
  ctx.fillRect(x + 38, y + 11, 6, 4); // mouth gap
}

function drawDinoRunning() {
  const x = dino.x;
  const y = dino.y;

  drawDinoUpperBody(x, y);

  ctx.fillStyle = INK_COLOR;
  // Each leg is a shin + a slightly wider foot flare at the bottom.
  // Alternating which leg is "planted" (long, foot on the ground) vs.
  // "lifted" (short, foot in mid-air) each animation tick is what
  // actually creates the running motion.
  if (runFrame === 0) {
    ctx.fillRect(x + 12, y + 32, 8, 12); // back shin: planted
    ctx.fillRect(x + 10, y + 44, 12, 3); // back foot (touches the ground)
    ctx.fillRect(x + 26, y + 32, 8, 6);  // front shin: lifted
    ctx.fillRect(x + 24, y + 38, 12, 3); // front foot (mid-air)
  } else {
    ctx.fillRect(x + 12, y + 32, 8, 6);
    ctx.fillRect(x + 10, y + 38, 12, 3);
    ctx.fillRect(x + 26, y + 32, 8, 12);
    ctx.fillRect(x + 24, y + 44, 12, 3);
  }
}

function drawDinoJumping() {
  const x = dino.x;
  const y = dino.y;

  drawDinoUpperBody(x, y);

  // Both legs tucked together underneath while airborne — no
  // alternation, since the dino isn't touching the ground to "step".
  ctx.fillStyle = INK_COLOR;
  ctx.fillRect(x + 14, y + 32, 16, 8);
  ctx.fillRect(x + 12, y + 40, 20, 3);
}

function drawDinoDucking() {
  const x = dino.x;
  const y = dino.y;

  // A long, low body — this is why the duck hitbox is wider/shorter.
  ctx.fillStyle = INK_COLOR;
  ctx.fillRect(x, y + 8, 50, 14);   // body
  ctx.fillRect(x + 42, y, 17, 14);  // lowered head

  ctx.fillStyle = SKY_COLOR;
  ctx.fillRect(x + 52, y + 4, 3, 3);  // eye
  ctx.fillRect(x + 56, y + 9, 3, 3);  // mouth gap, same trick as standing

  ctx.fillStyle = INK_COLOR;
  // Short legs, still alternating so it doesn't freeze mid-slide.
  // (Heights kept small on purpose: y + 21 + 4 = 25 = DUCK_HEIGHT exactly,
  // so the planted leg touches the ground line without overshooting it.)
  if (runFrame === 0) {
    ctx.fillRect(x + 6, y + 21, 6, 3);
    ctx.fillRect(x + 20, y + 21, 6, 4);
  } else {
    ctx.fillRect(x + 6, y + 21, 6, 4);
    ctx.fillRect(x + 20, y + 21, 6, 3);
  }
}

// Draws every obstacle currently on screen, dispatching to the right
// shape based on its type.
function drawObstacles() {
  obstacles.forEach((obstacle) => {
    if (obstacle.type === 'bird') {
      drawBird(obstacle);
    } else {
      drawCactus(obstacle);
    }
  });
}

function drawCactus(obstacle) {
  ctx.fillStyle = INK_COLOR;
  const { x, y, height } = obstacle;

  if (obstacle.shape === 'big') {
    ctx.fillRect(x + 8, y, 8, height);   // main stalk
    ctx.fillRect(x, y + 14, 8, 6);       // left arm connector
    ctx.fillRect(x, y + 4, 6, 12);       // left arm (points up)
    ctx.fillRect(x + 16, y + 20, 8, 6);  // right arm connector
    ctx.fillRect(x + 18, y + 10, 6, 12); // right arm (points up)
  } else {
    ctx.fillRect(x + 3, y, 8, height);   // small: a plain single stalk
  }
}

function drawBird(obstacle) {
  ctx.fillStyle = INK_COLOR;
  const { x, y } = obstacle;

  ctx.fillRect(x + 10, y + 8, 14, 8); // body

  // Wings alternate between a raised and lowered position each
  // animation tick — that's the flapping motion.
  if (wingFrame === 0) {
    ctx.fillRect(x, y, 10, 6);       // left wing raised
    ctx.fillRect(x + 24, y, 10, 6);  // right wing raised
  } else {
    ctx.fillRect(x, y + 14, 10, 6);      // left wing lowered
    ctx.fillRect(x + 24, y + 14, 10, 6); // right wing lowered
  }
}

// One frame of the game: update the physics, then redraw.
function gameLoop() {
  update();
  updateObstacles();
  updateScore();
  updateAnimation();
  updateGround();

  if (checkCollisions()) {
    gameOver();
  }

  draw(); // draw this final frame too, so the crash is visible

  if (isGameOver) {
    return; // don't schedule another frame — the loop stops here
  }

  // requestAnimationFrame asks the browser to call gameLoop again right
  // before its next repaint (usually ~60 times per second). This is the
  // standard way to animate smoothly in the browser — much smoother than
  // setInterval for continuous motion like gravity/falling.
  requestAnimationFrame(gameLoop);
}

// Kick off the loop.
requestAnimationFrame(gameLoop);

// ==================== Step 10: restart button ====================

const restartBtn = document.getElementById('restartBtn');

// Puts every piece of game state back to how it was at the very start,
// then restarts the loop (which had stopped itself in gameOver()).
// Note: highScore is intentionally NOT reset — it's meant to persist.
function resetGame() {
  dino = {
    x: DINO_X,
    y: GROUND_Y - STAND_HEIGHT,
    width: STAND_WIDTH,
    height: STAND_HEIGHT,
  };
  velocityY = 0;
  isJumping = false;
  isDucking = false;

  obstacles = [];
  framesSinceLastObstacle = 0;
  obstacleInterval = randomObstacleInterval();
  gameSpeed = INITIAL_GAME_SPEED;

  score = 0;
  scoreEl.textContent = score;

  animationTimer = 0;
  runFrame = 0;
  wingFrame = 0;
  groundOffset = 0;

  isGameOver = false;
  gameOverMessageEl.classList.add('hidden');

  // The loop stopped calling itself once isGameOver became true;
  // this is what kicks it back into motion.
  requestAnimationFrame(gameLoop);
}

restartBtn.addEventListener('click', resetGame);
