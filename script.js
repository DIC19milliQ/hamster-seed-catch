const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const scoreEl = document.getElementById("score");
const livesEl = document.getElementById("lives");
const missesEl = document.getElementById("misses");
const timeEl = document.getElementById("time");
const statusTextEl = document.getElementById("statusText");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayText = document.getElementById("overlayText");
const restartButton = document.getElementById("restartButton");
const muteButton = document.getElementById("muteButton");
const actionButton = document.getElementById("actionButton");
const playPanel = document.querySelector(".play-panel");

const sprite = new Image();
sprite.src = "assets/ikkyu-spritesheet.png";

const frameSize = 64;
const columns = 8;
const groundY = canvas.height - 58;
const missLimit = 2;
const wheelDuration = 2.8;
const wheelGraceDuration = 1.15;
const SPEED_EFFECT_DURATION_MS = 6000;
const speedEffectDuration = SPEED_EFFECT_DURATION_MS / 1000;
const pickupReactionDuration = 0.36;
const damageReactionDuration = 0.42;
const actionSequence = [1, 0, -1, 0];
const speedMultipliers = {
  normal: 1,
  meat: 1.42,
  vegetable: 0.58,
};
const actionKeys = new Set([
  "Space",
  "Enter",
  "NumpadEnter",
  "Numpad0",
  "Numpad1",
  "Numpad2",
  "Numpad3",
  "Numpad4",
  "Numpad5",
  "Numpad6",
  "Numpad7",
  "Numpad8",
  "Numpad9",
]);

let state = "ready";
let score = 0;
let lives = 3;
let misses = 0;
let elapsed = 0;
let lastTime = 0;
let spawnTimer = 0;
let catchFlash = 0;
let missFlash = 0;
let wheelTimer = 0;
let wheelGraceTimer = 0;
let speedEffectTimer = 0;
let speedEffectType = "normal";
let pickupReactionTimer = 0;
let damageReactionTimer = 0;
let controlStep = 3;
let moveDirection = 0;
let statusMessage = "Ready";
let statusMessageTimer = 0;
let muted = false;
let audio = null;
let floatTexts = [];

const player = {
  x: canvas.width / 2,
  y: groundY,
  width: 92,
  height: 92,
  speed: 430,
  direction: 1,
  frameTime: 0,
  frameIndex: 0,
};

const items = [];

const itemTypes = {
  seed: {
    score: 1,
    radius: 13,
    color: "#302018",
    accent: "#f7d07a",
    label: "+1",
  },
  gold: {
    score: 5,
    radius: 14,
    color: "#f6c547",
    accent: "#fff4a6",
    label: "+5",
  },
  rock: {
    score: 0,
    radius: 17,
    color: "#5f5f66",
    accent: "#2e2e33",
    label: "Rock! -1 Life",
  },
  heart: {
    score: 0,
    radius: 14,
    color: "#f06a8b",
    accent: "#fff0f5",
    label: "+1 LIFE",
  },
  wheel: {
    score: 0,
    radius: 22,
    color: "#7bb0bc",
    accent: "#fff7d8",
    label: "WHEEL!",
  },
  meat: {
    score: 0,
    radius: 18,
    color: "#b94a3e",
    accent: "#fff0df",
    label: "Speed Up",
  },
  vegetable: {
    score: 0,
    radius: 18,
    color: "#f47c22",
    accent: "#4f9a48",
    label: "Speed Down",
  },
};

const animations = {
  idle: [0, 1, 2, 3],
  right: [4, 5, 6, 7, 8, 9],
  left: [10, 11, 12, 13, 14, 15],
  failed: [28, 29, 30, 31],
  working: [32, 33, 34, 35, 36, 37],
};

function resetGame() {
  startAudio();
  state = "playing";
  score = 0;
  lives = 3;
  misses = 0;
  elapsed = 0;
  spawnTimer = 0.55;
  catchFlash = 0;
  missFlash = 0;
  wheelTimer = 0;
  wheelGraceTimer = 0;
  speedEffectTimer = 0;
  speedEffectType = "normal";
  pickupReactionTimer = 0;
  damageReactionTimer = 0;
  controlStep = 3;
  moveDirection = 0;
  statusMessage = "Catch seeds!";
  statusMessageTimer = 1.1;
  player.x = canvas.width / 2;
  player.direction = 1;
  player.frameTime = 0;
  player.frameIndex = 0;
  items.length = 0;
  floatTexts = [];
  updateHud();
  updateActionButton();
  hideOverlay();
}

function updateHud() {
  scoreEl.textContent = score;
  livesEl.textContent = lives;
  missesEl.textContent = `${misses}/${missLimit}`;
  timeEl.textContent = Math.floor(elapsed);

  if (state === "paused") {
    statusTextEl.textContent = "Paused";
  } else if (wheelTimer > 0) {
    statusTextEl.textContent = `Wheel! ${Math.ceil(wheelTimer)}s`;
  } else if (speedEffectTimer > 0) {
    statusTextEl.textContent = speedEffectType === "meat" ? `Speed Up ${Math.ceil(speedEffectTimer)}s` : `Speed Down ${Math.ceil(speedEffectTimer)}s`;
  } else if (statusMessageTimer > 0) {
    statusTextEl.textContent = statusMessage;
  } else {
    statusTextEl.textContent = state === "playing" ? "Catch seeds!" : "Ready";
  }

  updateSpeedEffectClass();
}

function showOverlay(title, text, buttonText, buttonVisible = true) {
  overlayTitle.textContent = title;
  overlayText.textContent = text;
  restartButton.textContent = buttonText;
  restartButton.hidden = !buttonVisible;
  overlay.classList.add("is-visible");
}

function hideOverlay() {
  overlay.classList.remove("is-visible");
  restartButton.hidden = false;
}

function pauseGame() {
  if (state !== "playing") {
    return;
  }
  state = "paused";
  stopMusic();
  showOverlay("Paused", "Escで再開", "Resume");
  updateHud();
  updateActionButton();
}

function resumeGame() {
  if (state !== "paused") {
    return;
  }
  state = "playing";
  hideOverlay();
  startAudio();
  updateHud();
  updateActionButton();
}

function togglePause() {
  if (state === "playing") {
    pauseGame();
  } else if (state === "paused") {
    resumeGame();
  }
}

function updateActionButton() {
  if (!actionButton) {
    return;
  }

  const nextDirection = actionSequence[(controlStep + 1) % actionSequence.length];
  actionButton.classList.toggle("is-disabled", state !== "playing");
  actionButton.classList.toggle("is-left", nextDirection < 0);
  actionButton.classList.toggle("is-stop", nextDirection === 0);
  actionButton.textContent = state === "playing" ? "操作切替" : "Start";
}

function updateSpeedEffectClass() {
  if (!playPanel) {
    return;
  }

  playPanel.classList.toggle("speed-up", state === "playing" && speedEffectTimer > 0 && speedEffectType === "meat");
  playPanel.classList.toggle("speed-down", state === "playing" && speedEffectTimer > 0 && speedEffectType === "vegetable");
}
function pressActionButton() {
  if (state !== "playing") {
    return;
  }

  controlStep = (controlStep + 1) % actionSequence.length;
  moveDirection = actionSequence[controlStep];
  if (moveDirection !== 0) {
    player.direction = moveDirection;
  }
  statusMessage = moveDirection > 0 ? "Run Right" : moveDirection < 0 ? "Run Left" : "Stop";
  statusMessageTimer = 0.7;
  updateActionButton();
  updateHud();
}

function getDifficulty() {
  const timeLevel = Math.min(elapsed / 95, 1);
  const scoreLevel = Math.min(score / 80, 1);
  const level = Math.max(timeLevel, scoreLevel * 0.8);

  return {
    level,
    spawnInterval: 1.34 - level * 0.3,
    speedBonus: level * 48,
    maxActive: elapsed < 30 ? 3 : 4,
  };
}

function chooseItemType() {
  const level = getDifficulty().level;
  const activeRock = items.filter((item) => item.type === "rock").length;
  const activeWheel = items.filter((item) => item.type === "wheel").length;
  const rockChance = activeRock > 0 || wheelTimer > 0 ? 0.025 : elapsed < 18 ? 0.025 : 0.045 + level * 0.055;
  const wheelChance = activeWheel > 0 || activeRock > 1 || wheelTimer > 0 ? 0 : elapsed < 30 ? 0.018 : 0.045 + level * 0.025;
  const goldChance = 0.08 + level * 0.03;
  const heartChance = lives < 3 ? 0.055 : 0.018;
  const meatChance = elapsed < 12 ? 0.018 : 0.038;
  const vegetableChance = elapsed < 18 ? 0.014 : 0.034;
  const roll = Math.random();
  let cursor = heartChance;

  if (roll < cursor) return "heart";
  cursor += wheelChance;
  if (roll < cursor) return "wheel";
  cursor += rockChance;
  if (roll < cursor) return "rock";
  cursor += meatChance;
  if (roll < cursor) return "meat";
  cursor += vegetableChance;
  if (roll < cursor) return "vegetable";
  cursor += goldChance;
  if (roll < cursor) return "gold";

  return "seed";
}

function spawnItem() {
  const difficulty = getDifficulty();

  if (items.length >= difficulty.maxActive) {
    return;
  }

  const type = chooseItemType();
  const spec = itemTypes[type];
  const baseSpeed = {
    wheel: 104,
    rock: 108,
    gold: 122,
    meat: 116,
    vegetable: 110,
  }[type] || 118;
  const speedRange = type === "wheel" ? 24 : type === "rock" ? 30 : 42;

  items.push({
    type,
    x: 42 + Math.random() * (canvas.width - 84),
    y: -28,
    radius: spec.radius,
    speed: baseSpeed + Math.random() * speedRange + difficulty.speedBonus,
    rotation: Math.random() * Math.PI,
    spin: (Math.random() > 0.5 ? 1 : -1) * (1.15 + Math.random() * 1.45),
  });
}

function update(delta) {
  if (state !== "playing") {
    return;
  }

  elapsed += delta;
  const wasInWheel = wheelTimer > 0;

  wheelTimer = Math.max(0, wheelTimer - delta);
  wheelGraceTimer = Math.max(0, wheelGraceTimer - delta);
  speedEffectTimer = Math.max(0, speedEffectTimer - delta);
  pickupReactionTimer = Math.max(0, pickupReactionTimer - delta);
  damageReactionTimer = Math.max(0, damageReactionTimer - delta);
  statusMessageTimer = Math.max(0, statusMessageTimer - delta);

  if (speedEffectTimer <= 0) {
    speedEffectType = "normal";
  }

  if (wasInWheel && wheelTimer <= 0) {
    playSound("wheelEnd");
    addFloatText(player.x, player.y - 52, "free!", "#2b7a78");
  }

  if (moveDirection !== 0 && wheelTimer <= 0) {
    const multiplier = speedMultipliers[speedEffectType] || speedMultipliers.normal;
    player.x += moveDirection * player.speed * multiplier * delta;
    player.direction = moveDirection;
  }

  player.x = clamp(player.x, player.width / 2, canvas.width - player.width / 2);
  if (moveDirection > 0 && player.x >= canvas.width - player.width / 2) {
    moveDirection = -1;
    player.direction = -1;
    controlStep = 2;
    statusMessage = "Turn Left";
    statusMessageTimer = 0.55;
    updateActionButton();
  } else if (moveDirection < 0 && player.x <= player.width / 2) {
    moveDirection = 1;
    player.direction = 1;
    controlStep = 0;
    statusMessage = "Turn Right";
    statusMessageTimer = 0.55;
    updateActionButton();
  }

  player.frameTime += delta;
  if (player.frameTime >= 0.11) {
    player.frameIndex += 1;
    player.frameTime = 0;
  }

  spawnTimer -= delta;
  if (spawnTimer <= 0) {
    spawnItem();
    const difficulty = getDifficulty();
    spawnTimer = difficulty.spawnInterval + Math.random() * 0.34;
  }

  catchFlash = Math.max(0, catchFlash - delta);
  missFlash = Math.max(0, missFlash - delta);
  updateFloatTexts(delta);

  for (let i = items.length - 1; i >= 0; i -= 1) {
    const item = items[i];
    item.y += item.speed * delta;
    item.rotation += item.spin * delta;

    if (isCaught(item)) {
      if (item.type === "rock" && (wheelTimer > 0 || wheelGraceTimer > 0)) {
        continue;
      }
      collectItem(item);
      items.splice(i, 1);
      continue;
    }

    if (item.y - item.radius > canvas.height) {
      items.splice(i, 1);
      if (item.type === "seed") {
        addMiss(item.x, canvas.height - 44);
      }
    }
  }

  updateHud();
}

function collectItem(item) {
  if (item.type === "rock") {
    lives -= 1;
    missFlash = 0.22;
    damageReactionTimer = damageReactionDuration;
    statusMessage = "Rock! -1 Life";
    statusMessageTimer = 1.2;
    addFloatText(item.x, item.y, "- life", "#e4503f");
    playSound("danger");
  } else if (item.type === "heart") {
    lives = Math.min(5, lives + 1);
    catchFlash = 0.18;
    statusMessage = "Life +1";
    statusMessageTimer = 1;
    addFloatText(item.x, item.y, "+ life", "#e85c85");
    playSound("heart");
  } else if (item.type === "wheel") {
    wheelTimer = wheelDuration;
    wheelGraceTimer = wheelGraceDuration;
    missFlash = 0.12;
    statusMessage = "Wheel!";
    statusMessageTimer = 1;
    addFloatText(item.x, item.y, "wheel!", "#2b7a78");
    playSound("wheel");
  } else if (item.type === "meat" || item.type === "vegetable") {
    score += 10;
    speedEffectType = item.type;
    speedEffectTimer = speedEffectDuration;
    pickupReactionTimer = pickupReactionDuration;
    catchFlash = 0.16;
    statusMessage = `${itemTypes[item.type].label} +10`;
    statusMessageTimer = 1;
    addFloatText(item.x, item.y, "+10", item.type === "meat" ? "#b94a3e" : "#3f8d45");
    playSound(item.type === "meat" ? "speedUp" : "speedDown");
  } else {
    score += itemTypes[item.type].score;
    misses = Math.max(0, misses - 1);
    catchFlash = item.type === "gold" ? 0.22 : 0.16;
    statusMessage = item.type === "gold" ? "Gold +5 / Miss -1" : "Seed +1 / Miss -1";
    statusMessageTimer = 1;
    addFloatText(item.x, item.y, itemTypes[item.type].label, item.type === "gold" ? "#d99000" : "#5f3b23");
    playSound(item.type === "gold" ? "gold" : "seed");
  }

  if (lives <= 0) {
    gameOver();
  }
}

function addMiss(x, y) {
  misses += 1;
  missFlash = 0.16;
  statusMessage = `Miss ${misses}/${missLimit}`;
  statusMessageTimer = 1;
  addFloatText(x, y, `miss ${misses}/${missLimit}`, "#94612f");
  playSound("miss");

  if (misses >= missLimit) {
    lives -= 1;
    misses = 0;
    missFlash = 0.28;
    statusMessage = "Miss 2! -1 Life";
    statusMessageTimer = 1.2;
    addFloatText(canvas.width / 2, player.y - 76, "- life", "#e4503f");
    playSound("missLife");
  }

  if (lives <= 0) {
    gameOver();
  }
}

function gameOver() {
  if (state === "gameover") {
    return;
  }

  state = "gameover";
  moveDirection = 0;
  stopMusic();
  playSound("gameover");
  updateActionButton();
  updateSpeedEffectClass();
  showOverlay("Game Over", `Score: ${score} / Time: ${Math.floor(elapsed)}s`, "Restart");
}

function addFloatText(x, y, text, color) {
  floatTexts.push({
    x,
    y,
    text,
    color,
    life: 0.55,
    maxLife: 0.55,
  });
}

function updateFloatTexts(delta) {
  for (let i = floatTexts.length - 1; i >= 0; i -= 1) {
    const text = floatTexts[i];
    text.life -= delta;
    text.y -= 36 * delta;

    if (text.life <= 0) {
      floatTexts.splice(i, 1);
    }
  }
}

function isCaught(item) {
  const catchBox = {
    left: player.x - player.width * 0.38,
    right: player.x + player.width * 0.38,
    top: player.y - player.height * 0.52,
    bottom: player.y + player.height * 0.12,
  };

  return (
    item.x + item.radius > catchBox.left &&
    item.x - item.radius < catchBox.right &&
    item.y + item.radius > catchBox.top &&
    item.y - item.radius < catchBox.bottom
  );
}

function draw() {
  drawBackground();
  items.forEach(drawItem);
  drawFloatTexts();
  if (wheelTimer > 0) {
    drawWheelTrapAroundPlayer();
  }
  drawPlayer();

  if (catchFlash > 0) {
    drawCatchFlash();
  }

  if (missFlash > 0) {
    drawMissFlash();
  }
}

function drawBackground() {
  const wall = ctx.createLinearGradient(0, 0, 0, canvas.height);
  wall.addColorStop(0, "#f7e6c8");
  wall.addColorStop(0.62, "#efd7b4");
  wall.addColorStop(1, "#c89d69");
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "rgba(166, 118, 75, 0.18)";
  for (let x = 58; x < canvas.width; x += 88) {
    ctx.fillRect(x, 54, 5, canvas.height - 132);
  }

  ctx.fillStyle = "rgba(255, 250, 235, 0.46)";
  ctx.fillRect(48, 42, canvas.width - 96, 76);
  ctx.fillStyle = "rgba(123, 86, 57, 0.16)";
  ctx.fillRect(48, 114, canvas.width - 96, 4);

  ctx.fillStyle = "rgba(119, 145, 111, 0.22)";
  ctx.fillRect(92, 74, 92, 18);
  ctx.fillStyle = "rgba(123, 86, 57, 0.18)";
  ctx.fillRect(500, 68, 92, 20);

  ctx.fillStyle = "#a76f44";
  ctx.fillRect(0, canvas.height - 72, canvas.width, 72);
  ctx.fillStyle = "rgba(255, 238, 199, 0.22)";
  for (let y = canvas.height - 62; y < canvas.height; y += 18) {
    ctx.fillRect(0, y, canvas.width, 3);
  }
  ctx.fillStyle = "rgba(80, 48, 30, 0.12)";
  for (let x = 0; x < canvas.width; x += 96) {
    ctx.fillRect(x, canvas.height - 72, 4, 72);
  }

  ctx.fillStyle = "rgba(255, 249, 231, 0.62)";
  ctx.fillRect(0, 0, canvas.width, 28);
}

function drawItem(item) {
  if (item.type === "gold") {
    drawGoldSeed(item);
  } else if (item.type === "rock") {
    drawRockItem(item);
  } else if (item.type === "heart") {
    drawHeartItem(item);
  } else if (item.type === "wheel") {
    drawWheelItem(item);
  } else if (item.type === "meat") {
    drawMeatItem(item);
  } else if (item.type === "vegetable") {
    drawVegetableItem(item);
  } else {
    drawSeed(item);
  }
}

function drawSeed(item) {
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.rotate(item.rotation);
  ctx.fillStyle = itemTypes.seed.color;
  ctx.strokeStyle = itemTypes.seed.accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 0, item.radius * 0.58, item.radius, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(255, 232, 166, 0.75)";
  ctx.fillRect(-1.5, -item.radius * 0.72, 3, item.radius * 1.15);
  ctx.restore();
}

function drawGoldSeed(item) {
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.rotate(item.rotation);
  ctx.shadowColor = "rgba(105, 72, 0, 0.35)";
  ctx.shadowBlur = 8;
  ctx.fillStyle = itemTypes.gold.color;
  ctx.strokeStyle = "#8c5b00";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 0, item.radius * 0.64, item.radius * 1.05, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = itemTypes.gold.accent;
  ctx.fillRect(-2, -item.radius * 0.7, 4, item.radius * 1.1);
  ctx.restore();
}

function drawRockItem(item) {
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.rotate(item.rotation);
  ctx.fillStyle = itemTypes.rock.color;
  ctx.strokeStyle = itemTypes.rock.accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-item.radius * 0.8, -item.radius * 0.28);
  ctx.lineTo(-item.radius * 0.34, -item.radius * 0.92);
  ctx.lineTo(item.radius * 0.62, -item.radius * 0.72);
  ctx.lineTo(item.radius * 0.98, item.radius * 0.06);
  ctx.lineTo(item.radius * 0.5, item.radius * 0.84);
  ctx.lineTo(-item.radius * 0.58, item.radius * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
  ctx.beginPath();
  ctx.arc(item.radius * 0.22, -item.radius * 0.28, item.radius * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHeartItem(item) {
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.rotate(Math.sin(item.rotation) * 0.15);
  ctx.fillStyle = itemTypes.heart.color;
  ctx.strokeStyle = "#9c2f50";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, item.radius * 0.78);
  ctx.bezierCurveTo(-item.radius * 1.15, 0, -item.radius * 0.85, -item.radius * 0.9, 0, -item.radius * 0.42);
  ctx.bezierCurveTo(item.radius * 0.85, -item.radius * 0.9, item.radius * 1.15, 0, 0, item.radius * 0.78);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = itemTypes.heart.accent;
  ctx.beginPath();
  ctx.arc(-item.radius * 0.25, -item.radius * 0.2, item.radius * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWheelItem(item) {
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.rotate(item.rotation);
  ctx.shadowColor = "rgba(31, 76, 84, 0.28)";
  ctx.shadowBlur = 8;
  ctx.strokeStyle = "#2f6570";
  ctx.lineWidth = 4;
  ctx.fillStyle = "rgba(255, 247, 216, 0.92)";
  ctx.beginPath();
  ctx.arc(0, 0, item.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = itemTypes.wheel.color;
  ctx.lineWidth = 3;
  for (let i = 0; i < 8; i += 1) {
    const angle = (Math.PI * 2 * i) / 8;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * 4, Math.sin(angle) * 4);
    ctx.lineTo(Math.cos(angle) * (item.radius - 4), Math.sin(angle) * (item.radius - 4));
    ctx.stroke();
  }
  ctx.fillStyle = "#2f6570";
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMeatItem(item) {
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.rotate(Math.sin(item.rotation) * 0.18 - 0.18);
  ctx.shadowColor = "rgba(86, 34, 26, 0.22)";
  ctx.shadowBlur = 5;
  ctx.fillStyle = "#ffd6b8";
  ctx.beginPath();
  ctx.ellipse(0, 0, item.radius * 1.02, item.radius * 0.72, 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = itemTypes.meat.color;
  ctx.strokeStyle = "#7d2d29";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(0, 0, item.radius * 0.86, item.radius * 0.58, 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "rgba(93, 28, 24, 0.72)";
  ctx.lineWidth = 3;
  for (let i = -1; i <= 1; i += 1) {
    ctx.beginPath();
    ctx.moveTo(-item.radius * 0.5 + i * 7, -item.radius * 0.42);
    ctx.lineTo(-item.radius * 0.12 + i * 7, item.radius * 0.46);
    ctx.stroke();
  }
  ctx.fillStyle = "#ffe1c8";
  ctx.beginPath();
  ctx.ellipse(item.radius * 0.34, -item.radius * 0.18, item.radius * 0.25, item.radius * 0.17, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawVegetableItem(item) {
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.rotate(Math.sin(item.rotation) * 0.16 + 0.28);
  ctx.fillStyle = itemTypes.vegetable.accent;
  ctx.beginPath();
  ctx.moveTo(-item.radius * 0.48, -item.radius * 0.72);
  ctx.lineTo(-item.radius * 0.16, -item.radius * 1.28);
  ctx.lineTo(0, -item.radius * 0.76);
  ctx.lineTo(item.radius * 0.18, -item.radius * 1.32);
  ctx.lineTo(item.radius * 0.5, -item.radius * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = itemTypes.vegetable.color;
  ctx.strokeStyle = "#9a4d12";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-item.radius * 0.46, -item.radius * 0.58);
  ctx.bezierCurveTo(-item.radius * 0.34, item.radius * 0.18, -item.radius * 0.2, item.radius * 0.82, 0, item.radius);
  ctx.bezierCurveTo(item.radius * 0.22, item.radius * 0.78, item.radius * 0.38, item.radius * 0.18, item.radius * 0.46, -item.radius * 0.58);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "rgba(154, 77, 18, 0.65)";
  ctx.lineWidth = 2;
  for (let y = -0.2; y < 0.62; y += 0.28) {
    ctx.beginPath();
    ctx.moveTo(-item.radius * 0.22, item.radius * y);
    ctx.lineTo(item.radius * 0.24, item.radius * (y - 0.16));
    ctx.stroke();
  }
  ctx.restore();
}

function drawWheelTrapAroundPlayer() {
  const spin = performance.now() / 95;
  const radius = 52;

  ctx.save();
  ctx.translate(player.x, player.y - 28);
  ctx.rotate(spin);
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = "#2f6570";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255, 247, 216, 0.86)";
  ctx.lineWidth = 3;
  for (let i = 0; i < 10; i += 1) {
    const angle = (Math.PI * 2 * i) / 10;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.font = "900 20px Trebuchet MS, sans-serif";
  ctx.textAlign = "center";
  ctx.lineWidth = 5;
  ctx.strokeStyle = "rgba(255, 248, 229, 0.94)";
  ctx.fillStyle = "#2f6570";
  ctx.strokeText("Wheel!", player.x, player.y - 106);
  ctx.fillText("Wheel!", player.x, player.y - 106);
  ctx.restore();
}

function drawFloatTexts() {
  ctx.save();
  ctx.font = "700 15px Trebuchet MS, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  floatTexts.forEach((text) => {
    ctx.globalAlpha = Math.max(0, text.life / text.maxLife);
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(255, 248, 230, 0.92)";
    ctx.fillStyle = text.color;
    ctx.strokeText(text.text, text.x, text.y);
    ctx.fillText(text.text, text.x, text.y);
  });

  ctx.restore();
}

function drawPlayer() {
  const moving = wheelTimer <= 0 && moveDirection !== 0 && state === "playing";
  const animation = state === "gameover" ? animations.failed : wheelTimer > 0 ? animations.working : moving ? (player.direction < 0 ? animations.left : animations.right) : animations.idle;
  const frame = animation[player.frameIndex % animation.length];
  const sx = (frame % columns) * frameSize;
  const sy = Math.floor(frame / columns) * frameSize;
  const bounce = wheelTimer > 0 ? Math.sin(performance.now() / 42) * 5 : moving ? Math.sin(performance.now() / 80) * 3 : Math.sin(performance.now() / 360) * 2;
  const pickupProgress = pickupReactionTimer / pickupReactionDuration;
  const damageProgress = damageReactionTimer / damageReactionDuration;
  const jump = pickupReactionTimer > 0 ? Math.sin(pickupProgress * Math.PI) * -14 : 0;
  const hurtShake = damageReactionTimer > 0 ? Math.sin(damageProgress * Math.PI * 8) * 5 : 0;
  const hurtSink = damageReactionTimer > 0 ? Math.sin(damageProgress * Math.PI) * 7 : 0;
  const hurtScaleX = damageReactionTimer > 0 ? 1 + Math.sin(damageProgress * Math.PI) * 0.12 : 1;
  const hurtScaleY = damageReactionTimer > 0 ? 1 - Math.sin(damageProgress * Math.PI) * 0.16 : 1;
  const dx = player.x - player.width / 2 + hurtShake;
  const dy = player.y - player.height / 2 + bounce + jump + hurtSink;

  drawPlayerSpeedEffect(dx, dy, "back");

  if (!sprite.complete) {
    drawFallbackHamster(bounce);
    drawPlayerSpeedEffect(dx, dy, "front");
    return;
  }

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(dx + player.width / 2, dy + player.height);
  ctx.scale(hurtScaleX, hurtScaleY);
  ctx.drawImage(
    sprite,
    sx,
    sy,
    frameSize,
    frameSize,
    -player.width / 2,
    -player.height,
    player.width,
    player.height,
  );
  ctx.restore();
  drawPlayerSpeedEffect(dx, dy, "front");
}

function drawPlayerSpeedEffect(dx, dy, layer) {
  if (speedEffectTimer <= 0 || state !== "playing") {
    return;
  }

  const isSpeedUp = speedEffectType === "meat";
  const auraColor = isSpeedUp ? "255, 96, 42" : "70, 136, 255";
  const centerX = dx + player.width / 2;
  const centerY = dy + player.height * 0.56;

  ctx.save();
  if (layer === "back") {
    const glow = ctx.createRadialGradient(centerX, centerY, 12, centerX, centerY, 62);
    glow.addColorStop(0, `rgba(${auraColor}, 0.24)`);
    glow.addColorStop(0.58, `rgba(${auraColor}, 0.12)`);
    glow.addColorStop(1, `rgba(${auraColor}, 0)`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(centerX, centerY, 58, 48, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.globalAlpha = 0.58;
    ctx.strokeStyle = `rgba(${auraColor}, 0.48)`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(centerX, centerY, 45, 38, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFallbackHamster(bounce) {
  ctx.save();
  ctx.translate(player.x, player.y + bounce);
  ctx.fillStyle = "#b98254";
  ctx.beginPath();
  ctx.arc(0, -18, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff3d6";
  ctx.beginPath();
  ctx.arc(0, -8, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2b1b13";
  ctx.beginPath();
  ctx.arc(-12, -24, 4, 0, Math.PI * 2);
  ctx.arc(12, -24, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCatchFlash() {
  ctx.save();
  ctx.globalAlpha = catchFlash / 0.22;
  ctx.strokeStyle = "#fff3a0";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(player.x, player.y - 34, 46, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawMissFlash() {
  ctx.save();
  ctx.globalAlpha = missFlash / 0.22;
  ctx.fillStyle = "rgba(150, 32, 24, 0.2)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.restore();
}

function startAudio() {
  if (muted) {
    return;
  }

  if (!audio) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      return;
    }

    const context = new AudioContextClass();
    const master = context.createGain();
    const music = context.createGain();
    master.gain.value = 0.34;
    music.gain.value = 0.12;
    music.connect(master);
    master.connect(context.destination);
    audio = {
      context,
      master,
      music,
      musicStep: 0,
      musicTimer: null,
    };
  }

  if (audio.context.state === "suspended") {
    audio.context.resume();
  }

  startMusic();
}

function startMusic() {
  if (!audio || audio.musicTimer || muted) {
    return;
  }

  const notes = [523.25, 659.25, 783.99, 659.25, 587.33, 739.99, 880, 739.99];
  audio.musicTimer = window.setInterval(() => {
    if (!audio || muted || state !== "playing") {
      return;
    }

    const note = notes[audio.musicStep % notes.length];
    const beat = audio.musicStep % 8;
    playTone(note, 0.09, "triangle", audio.music, 0.45);
    if (beat === 0 || beat === 4) {
      playTone(note / 2, 0.16, "sine", audio.music, 0.32);
    }
    audio.musicStep += 1;
  }, 185);
}

function stopMusic() {
  if (!audio || !audio.musicTimer) {
    return;
  }

  window.clearInterval(audio.musicTimer);
  audio.musicTimer = null;
}

function playSound(name) {
  if (muted) {
    return;
  }

  startAudio();
  if (!audio) {
    return;
  }

  const effects = {
    seed: [[740, 0.055, "triangle", 0.32], [980, 0.045, "triangle", 0.24]],
    gold: [[880, 0.06, "triangle", 0.36], [1175, 0.07, "triangle", 0.3], [1568, 0.08, "sine", 0.22]],
    heart: [[660, 0.08, "sine", 0.26], [990, 0.1, "sine", 0.22]],
    danger: [[160, 0.14, "sawtooth", 0.3]],
    miss: [[310, 0.08, "square", 0.16]],
    missLife: [[220, 0.12, "sawtooth", 0.26], [165, 0.14, "sawtooth", 0.2]],
    wheel: [[520, 0.08, "square", 0.22], [390, 0.12, "triangle", 0.22]],
    wheelEnd: [[600, 0.06, "triangle", 0.24], [760, 0.08, "triangle", 0.22]],
    speedUp: [[760, 0.06, "triangle", 0.28], [1040, 0.07, "triangle", 0.22]],
    speedDown: [[420, 0.08, "sine", 0.24], [320, 0.1, "sine", 0.18]],
    gameover: [[220, 0.15, "sawtooth", 0.24], [185, 0.2, "sawtooth", 0.2]],
  };

  (effects[name] || []).forEach(([frequency, duration, type, gain], index) => {
    window.setTimeout(() => playTone(frequency, duration, type, audio.master, gain), index * 55);
  });
}

function playTone(frequency, duration, type, destination, gainValue) {
  if (!audio || muted) {
    return;
  }

  const now = audio.context.currentTime;
  const oscillator = audio.context.createOscillator();
  const gain = audio.context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, gainValue), now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  oscillator.connect(gain);
  gain.connect(destination);
  oscillator.start(now);
  oscillator.stop(now + duration + 0.02);
}

function loop(time) {
  const delta = Math.min((time - lastTime) / 1000 || 0, 0.033);
  lastTime = time;
  update(delta);
  draw();
  requestAnimationFrame(loop);
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

window.addEventListener("keydown", (event) => {
  if (event.code === "Escape") {
    event.preventDefault();
    togglePause();
    return;
  }

  if (actionKeys.has(event.code)) {
    event.preventDefault();
    if (state === "ready" || state === "gameover") {
      resetGame();
    } else {
      pressActionButton();
    }
  }
});

restartButton.addEventListener("click", () => {
  if (state === "paused") {
    resumeGame();
  } else {
    resetGame();
  }
});

if (actionButton) {
  actionButton.addEventListener("click", pressActionButton);
}

muteButton.addEventListener("click", () => {
  muted = !muted;
  muteButton.textContent = muted ? "Sound OFF" : "Sound ON";
  muteButton.setAttribute("aria-pressed", String(muted));

  if (muted) {
    stopMusic();
  } else if (state === "playing") {
    startAudio();
  }
});

sprite.addEventListener("load", draw);

showOverlay("種をキャッチしよう", "Startで開始。ゲーム中は操作ボタン、Space、Enter、テンキーで走る/止まるを切り替えます。", "Start");
updateHud();
updateActionButton();
requestAnimationFrame(loop);

