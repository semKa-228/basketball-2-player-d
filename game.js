const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Элементы интерфейса
const mainMenu = document.getElementById('mainMenu');
const startBtn = document.getElementById('startBtn');
const menuBtn = document.getElementById('menuBtn');
const soundToggleBtn = document.getElementById('soundToggleBtn');
const teamSizeSelect = document.getElementById('teamSizeSelect');
const color1Select = document.getElementById('color1Select');
const color2Select = document.getElementById('color2Select');

const score1El = document.getElementById('score1');
const score2El = document.getElementById('score2');
const labelP1 = document.getElementById('labelP1');
const labelP2 = document.getElementById('labelP2');
const timerEl = document.getElementById('timer');

const GRAVITY = 0.55;
const FLOOR_Y = 435;
let gameTime = 90;
let gameOver = true;
let timerInterval;
let soundEnabled = true;

// --- ЗВУКОВОЙ СИНТЕЗАТОР (Web Audio API) ---
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;

function playSound(type) {
  if (!soundEnabled) return;
  try {
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    const now = audioCtx.currentTime;

    if (type === 'bounce') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.12);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === 'shoot') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.15);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (type === 'score') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.1);
      osc.frequency.setValueAtTime(783.99, now + 0.2);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
      osc.start(now);
      osc.stop(now + 0.4);
    } else if (type === 'steal') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(300, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.08);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (type === 'whistle') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2800, now);
      osc.frequency.linearRampToValueAtTime(2600, now + 0.15);
      osc.frequency.linearRampToValueAtTime(2850, now + 0.35);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.45);
      osc.start(now);
      osc.stop(now + 0.45);
    }
  } catch (e) {
    // Игнорируем блокировку автовоспроизведения до первого клика
  }
}

soundToggleBtn.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  soundToggleBtn.textContent = soundEnabled ? '🔊 Звук: ВКЛ' : '🔇 Звук: ВЫКЛ';
  if (soundEnabled) playSound('steal');
});

// --- КЛАВИАТУРА И НАДЁЖНОЕ СЕНСОРНОЕ УПРАВЛЕНИЕ (Pointer Events) ---
const keys = {};

window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

document.querySelectorAll('.t-btn').forEach((btn) => {
  const code = btn.dataset.key;

  const activate = (e) => {
    e.preventDefault();
    keys[code] = true;
    btn.classList.add('pressed');
    if (btn.setPointerCapture && e.pointerId !== undefined) {
      try { btn.setPointerCapture(e.pointerId); } catch (err) {}
    }
  };

  const deactivate = (e) => {
    e.preventDefault();
    keys[code] = false;
    btn.classList.remove('pressed');
  };

  btn.addEventListener('pointerdown', activate);
  btn.addEventListener('pointerup', deactivate);
  btn.addEventListener('pointercancel', deactivate);
  btn.addEventListener('lostpointercapture', deactivate);
});

// --- ИГРОВЫЕ ОБЪЕКТЫ ---
const hoops = [
  { x: 65, y: 215, rimX: 102, rimY: 215, rimRadius: 28, side: 'left' },
  { x: 835, y: 215, rimX: 798, rimY: 215, rimRadius: 28, side: 'right' }
];

let players = [];
let scoreTeam1 = 0;
let scoreTeam2 = 0;
let ball = { x: 450, y: 150, radius: 14, vx: 0, vy: 0, angle: 0, owner: null, scoredCooldown: 0 };

const skinTones = ['#ffdbac', '#f1c27d', '#e0ac69', '#c68642', '#8d5524'];

function createPlayer(x, team, isBot, number, jerseyColors, controls, targetHoop) {
  const [primary, secondary] = jerseyColors.split('|');
  return {
    x,
    y: FLOOR_Y - 72,
    width: 34,
    height: 72,
    vx: 0,
    vy: 0,
    facing: team === 1 ? 1 : -1,
    walkCycle: 0,
    speed: isBot ? 4.1 + Math.random() * 0.8 : 5.5,
    jumpPower: -13.2,
    team,
    isBot,
    number,
    skinColor: skinTones[(number + team) % skinTones.length],
    primaryColor: primary,
    secondaryColor: secondary,
    controls,
    targetHoop,
    hasBall: false,
    stealCooldown: 0,
    aiDecisionTimer: Math.floor(Math.random() * 20)
  };
}

function initGame() {
  const teamSize = parseInt(teamSizeSelect.value, 10);
  const c1 = color1Select.value;
  const c2 = color2Select.value;

  labelP1.style.color = c1.split('|')[0] === '#f8f9fa' ? '#ffffff' : c1.split('|')[0];
  labelP2.style.color = c2.split('|')[0] === '#f8f9fa' ? '#ffffff' : c2.split('|')[0];

  players = [];
  for (let i = 0; i < teamSize; i++) {
    const isBot = i > 0;
    const startX = 160 + i * 48;
    const controls = isBot ? null : { left: 'KeyA', right: 'KeyD', up: 'KeyW', action: 'KeyS' };
    players.push(createPlayer(startX, 1, isBot, i + 1, c1, controls, hoops[1]));
  }

  for (let i = 0; i < teamSize; i++) {
    const isBot = i > 0;
    const startX = 706 - i * 48;
    const controls = isBot ? null : { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', action: 'ArrowDown' };
    players.push(createPlayer(startX, 2, isBot, i + 1, c2, controls, hoops[0]));
  }

  ball = {
    x: canvas.width / 2,
    y: 140,
    radius: 14,
    vx: 0,
    vy: 0,
    angle: 0,
    owner: null,
    scoredCooldown: 0
  };

  scoreTeam1 = 0;
  scoreTeam2 = 0;
  score1El.textContent = '0';
  score2El.textContent = '0';
  gameTime = 90;
  gameOver = false;
  mainMenu.classList.add('hidden');

  playSound('whistle');
  clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    if (!gameOver) {
      gameTime--;
      updateTimerDisplay();
      if (gameTime <= 0) endGame();
    }
  }, 1000);
  updateTimerDisplay();
}

function updateTimerDisplay() {
  const mins = String(Math.floor(gameTime / 60)).padStart(2, '0');
  const secs = String(gameTime % 60).padStart(2, '0');
  timerEl.textContent = `${mins}:${secs}`;
}

function endGame() {
  gameOver = true;
  clearInterval(timerInterval);
  playSound('whistle');
}

startBtn.addEventListener('click', initGame);
menuBtn.addEventListener('click', () => {
  gameOver = true;
  clearInterval(timerInterval);
  mainMenu.classList.remove('hidden');
});

// --- ИСКУССТВЕННЫЙ ИНТЕЛЛЕКТ ---
function updateBot(bot) {
  bot.aiDecisionTimer++;
  const distToHoop = Math.abs(bot.x - bot.targetHoop.rimX);

  if (bot.hasBall) {
    const dir = bot.targetHoop.rimX > bot.x ? 1 : -1;
    if (distToHoop > 260) {
      bot.vx = dir * bot.speed;
    } else {
      if (bot.y + bot.height >= FLOOR_Y && Math.random() < 0.08) {
        bot.vy = bot.jumpPower;
      }
      if (bot.aiDecisionTimer % 25 === 0) {
        shootBall(bot);
      }
    }
  } else {
    const targetX = ball.owner && ball.owner.team === bot.team
      ? (bot.team === 1 ? 280 + bot.number * 55 : 620 - bot.number * 55)
      : ball.x;

    const diff = targetX - bot.x;
    if (Math.abs(diff) > 20) {
      bot.vx = Math.sign(diff) * bot.speed;
    } else {
      bot.vx *= 0.8;
    }

    if (ball.owner && ball.owner.team !== bot.team && bot.stealCooldown === 0) {
      if (Math.hypot(bot.x - ball.owner.x, bot.y - ball.owner.y) < 54) {
        stealBall(bot, ball.owner);
      }
    }
    if (!ball.owner && ball.y < bot.y - 30 && Math.abs(bot.x - bot.x) < 40 && bot.y + bot.height >= FLOOR_Y) {
      bot.vy = bot.jumpPower;
    }
  }
}

function stealBall(thief, victim) {
  victim.hasBall = false;
  thief.hasBall = true;
  ball.owner = thief;
  victim.stealCooldown = 45;
  thief.stealCooldown = 35;
  playSound('steal');
}

function updatePlayer(p) {
  if (p.stealCooldown > 0) p.stealCooldown--;

  if (p.isBot) {
    updateBot(p);
  } else {
    if (keys[p.controls.left]) {
      p.vx = -p.speed;
    } else if (keys[p.controls.right]) {
      p.vx = p.speed;
    } else {
      p.vx *= 0.8;
    }

    if (keys[p.controls.up] && p.y + p.height >= FLOOR_Y) {
      p.vy = p.jumpPower;
    }

    if (keys[p.controls.action]) {
      if (p.hasBall) {
        shootBall(p);
      } else if (ball.owner && ball.owner.team !== p.team && p.stealCooldown === 0) {
        if (Math.hypot(p.x - ball.owner.x, p.y - ball.owner.y) < 58) {
          stealBall(p, ball.owner);
        }
      }
    }
  }

  if (Math.abs(p.vx) > 0.3) {
    p.facing = Math.sign(p.vx);
    if (p.y + p.height >= FLOOR_Y) p.walkCycle += 0.25;
  } else {
    p.walkCycle = 0;
  }

  p.vy += GRAVITY;
  p.x += p.vx;
  p.y += p.vy;

  if (p.y + p.height > FLOOR_Y) {
    p.y = FLOOR_Y - p.height;
    p.vy = 0;
  }
  if (p.x < 12) p.x = 12;
  if (p.x + p.width > canvas.width - 12) p.x = canvas.width - 12 - p.width;
}

function shootBall(p) {
  p.hasBall = false;
Используйте код с осторожностью.
ball.owner = null;
p.stealCooldown = 28;
playSound('shoot');
const targetX = p.targetHoop.rimX;
const targetY = p.targetHoop.rimY - 32;
const dx = targetX - ball.x;
const dy = targetY - ball.y;
const flightTime = 42;
ball.vx = dx / flightTime;
ball.vy = (dy - 0.5 * GRAVITY * flightTime * flightTime) / flightTime;
}
function updateBall() {
if (ball.scoredCooldown > 0) ball.scoredCooldown--;
if (ball.owner) {
const p = ball.owner;
const offset = p.facing === 1 ? p.width + 6 : -6;
ball.x = p.x + offset;
const dribble = Math.abs(Math.sin(Date.now() * 0.012));
ball.y = p.y + 34 + dribble * 16;
ball.angle += p.vx * 0.08;
ball.vx = 0;
ball.vy = 0;
return;
}
ball.vy += GRAVITY * 0.85;
ball.x += ball.vx;
ball.y += ball.vy;
ball.angle += ball.vx * 0.06;
// Пол
if (ball.y + ball.radius > FLOOR_Y) {
if (Math.abs(ball.vy) > 2.5) playSound('bounce');
ball.y = FLOOR_Y - ball.radius;
ball.vy = -ball.vy * 0.72;
ball.vx *= 0.92;
}
// Стены и потолок
if (ball.x - ball.radius < 0) {
ball.x = ball.radius;
ball.vx = -ball.vx * 0.7;
}
if (ball.x + ball.radius > canvas.width) {
ball.x = canvas.width - ball.radius;
ball.vx = -ball.vx * 0.7;
}
if (ball.y - ball.radius < 0) {
ball.y = ball.radius;
ball.vy = -ball.vy * 0.5;
}
// Кольца и щиты
hoops.forEach((h) => {
const boardX = h.side === 'left' ? h.x - 10 : h.x;
if (
ball.x + ball.radius > boardX &&
ball.x - ball.radius < boardX + 10 &&
ball.y > h.y - 75 &&
ball.y < h.y + 20
) {
playSound('bounce');
ball.vx = -ball.vx * 0.65;
ball.x = h.side === 'left' ? boardX + 10 + ball.radius : boardX - ball.radius;
}
const edges = [h.rimX - h.rimRadius, h.rimX + h.rimRadius];
edges.forEach((ex) => {
const dist = Math.hypot(ball.x - ex, ball.y - h.rimY);
if (dist < ball.radius + 4) {
playSound('bounce');
const angle = Math.atan2(ball.y - h.rimY, ball.x - ex);
const speed = Math.hypot(ball.vx, ball.vy) * 0.65;
ball.vx = Math.cos(angle) * speed;
ball.vy = Math.sin(angle) * speed;
}
});
// Гол
if (
ball.scoredCooldown === 0 &&
ball.vy > 0 &&
Math.abs(ball.x - h.rimX) < h.rimRadius - 6 &&
Math.abs(ball.y - h.rimY) < 10
) {
ball.scoredCooldown = 50;
playSound('score');
if (h.side === 'right') {
scoreTeam1 += 2;
score1El.textContent = scoreTeam1;
} else {
scoreTeam2 += 2;
score2El.textContent = scoreTeam2;
}
}
});
// Подбор мяча
for (const p of players) {
if (p.stealCooldown === 0 && ball.scoredCooldown < 35) {
if (
ball.x + ball.radius > p.x &&
ball.x - ball.radius < p.x + p.width &&
ball.y + ball.radius > p.y &&
ball.y - ball.radius < p.y + p.height
) {
ball.owner = p;
p.hasBall = true;
break;
}
}
}
}
// --- РЕАЛИСТИЧНАЯ ОТРИСОВКА АРЕНЫ, ИГРОКОВ И МЯЧА ---
function drawArena() {
// Фон зала (градиент)
const wallGrad = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
wallGrad.addColorStop(0, '#121629');
wallGrad.addColorStop(0.65, '#1e2749');
wallGrad.addColorStop(1, '#2b355c');
ctx.fillStyle = wallGrad;
ctx.fillRect(0, 0, canvas.width, FLOOR_Y);
// Прожекторы под потолком
[180, 450, 720].forEach((lx) => {
const beam = ctx.createRadialGradient(lx, 10, 5, lx, 160, 220);
beam.addColorStop(0, 'rgba(255, 250, 220, 0.25)');
beam.addColorStop(1, 'rgba(255, 250, 220, 0)');
ctx.fillStyle = beam;
ctx.beginPath();
ctx.moveTo(lx - 20, 0);
ctx.lineTo(lx + 20, 0);
ctx.lineTo(lx + 160, FLOOR_Y);
ctx.lineTo(lx - 160, FLOOR_Y);
ctx.fill();
ctx.fillStyle = '#fff9d6';
ctx.fillRect(lx - 18, 0, 36, 6);
});
// Силуэты трибун
ctx.fillStyle = 'rgba(10, 12, 22, 0.55)';
for (let row = 0; row < 3; row++) {
const ry = 310 + row * 35;
ctx.fillRect(0, ry, canvas.width, 32);
for (let sx = 15; sx < canvas.width; sx += 26) {
ctx.beginPath();
ctx.arc(sx + (row % 2) * 10, ry - 4, 7, 0, Math.PI * 2);
ctx.fill();
}
}
// Паркет (деревянный пол с градиентом и досками)
const floorGrad = ctx.createLinearGradient(0, FLOOR_Y, 0, canvas.height);
floorGrad.addColorStop(0, '#df9e55');
floorGrad.addColorStop(0.3, '#c8833b');
floorGrad.addColorStop(1, '#9c5f22');
ctx.fillStyle = floorGrad;
ctx.fillRect(0, FLOOR_Y, canvas.width, canvas.height - FLOOR_Y);
// Линии паркетных досок
ctx.strokeStyle = 'rgba(90, 45, 10, 0.25)';
ctx.lineWidth = 1;
for (let py = FLOOR_Y + 12; py < canvas.height; py += 14) {
ctx.beginPath();
ctx.moveTo(0, py);
ctx.lineTo(canvas.width, py);
ctx.stroke();
}
// Белая разметка площадки
ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
ctx.lineWidth = 3;
ctx.beginPath();
ctx.moveTo(canvas.width / 2, FLOOR_Y);
ctx.lineTo(canvas.width / 2, canvas.height);
ctx.stroke();
// Трёхсекундные зоны под кольцами
ctx.fillStyle = 'rgba(200, 50, 50, 0.22)';
ctx.fillRect(0, FLOOR_Y, 175, canvas.height - FLOOR_Y);
ctx.fillRect(canvas.width - 175, FLOOR_Y, 175, canvas.height - FLOOR_Y);
}
function drawHoops() {
hoops.forEach((h) => {
// Металлическая стойка с мягкой защитой
const poleX = h.side === 'left' ? h.x - 28 : h.x + 16;
ctx.fillStyle = '#2b2d42';
ctx.fillRect(poleX, h.y - 35, 12, FLOOR_Y - (h.y - 35));
ctx.fillStyle = '#d90429';
ctx.fillRect(poleX - 2, FLOOR_Y - 110, 16, 110);
// Стеклянный щит с бликом
const boardX = h.side === 'left' ? h.x - 10 : h.x;
ctx.fillStyle = 'rgba(220, 240, 255, 0.35)';
ctx.fillRect(boardX, h.y - 75, 10, 95);
ctx.strokeStyle = '#ffffff';
ctx.lineWidth = 2.5;
ctx.strokeRect(boardX, h.y - 75, 10, 95);
// Крепление кольца
ctx.fillStyle = '#ff5400';
const mountX = h.side === 'left' ? boardX + 10 : boardX - 8;
ctx.fillRect(mountX, h.rimY - 3, 8, 8);
// Детализированная сетка с перекрестием
ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
ctx.lineWidth = 1.6;
const leftRim = h.rimX - h.rimRadius;
const rightRim = h.rimX + h.rimRadius;
ctx.beginPath();
for (let i = 0; i <= 4; i++) {
const topX = leftRim + 4 + i * ((h.rimRadius * 2 - 8) / 4);
const botX = leftRim + 10 + i * ((h.rimRadius * 2 - 20) / 4);
ctx.moveTo(topX, h.rimY);
ctx.lineTo(botX, h.rimY + 36);
}
ctx.moveTo(leftRim + 6, h.rimY + 12);
ctx.lineTo(rightRim - 6, h.rimY + 12);
ctx.moveTo(leftRim + 8, h.rimY + 24);
ctx.lineTo(rightRim - 8, h.rimY + 24);
ctx.stroke();
// Оранжевое кольцо
ctx.strokeStyle = '#ff5400';
ctx.lineWidth = 5;
ctx.lineCap = 'round';
ctx.beginPath();
ctx.moveTo(leftRim, h.rimY);
ctx.lineTo(rightRim, h.rimY);
ctx.stroke();
});
}
function drawPlayer(p) {
const centerX = p.x + p.width / 2;
// Тень на паркете (уменьшается при прыжке)
const heightAboveFloor = FLOOR_Y - (p.y + p.height);
const shadowScale = Math.max(0.35, 1 - heightAboveFloor / 250);
ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
ctx.beginPath();
ctx.ellipse(centerX, FLOOR_Y + 2, 18 * shadowScale, 5 * shadowScale, 0, 0, Math.PI * 2);
ctx.fill();
// Анимация ног и кроссовки
const legSwing = Math.sin(p.walkCycle) * 6;
ctx.fillStyle = p.skinColor;
ctx.fillRect(p.x + 7, p.y + 54, 7, 13 + legSwing * 0.4);
ctx.fillRect(p.x + 20, p.y + 54, 7, 13 - legSwing * 0.4);
// Кроссовки
ctx.fillStyle = '#ffffff';
ctx.fillRect(p.x + 5, p.y + 66 + legSwing * 0.4, 10, 6);
ctx.fillRect(p.x + 19, p.y + 66 - legSwing * 0.4, 10, 6);
// Шорты
ctx.fillStyle = p.secondaryColor;
ctx.beginPath();
ctx.roundRect(p.x + 2, p.y + 42, p.width - 4, 16, 3);
ctx.fill();
// Майка с объёмом
ctx.fillStyle = p.primaryColor;
ctx.beginPath();
ctx.roundRect(p.x + 2, p.y + 18, p.width - 4, 26, 4);
ctx.fill();
// Боковые вставки на майке
ctx.fillStyle = p.secondaryColor;
ctx.fillRect(p.x + 2, p.y + 20, 3, 22);
ctx.fillRect(p.x + p.width - 5, p.y + 20, 3, 22);
// Номер игрока
ctx.fillStyle = p.secondaryColor;
ctx.font = 'bold 13px sans-serif';
ctx.textAlign = 'center';
ctx.fillText(p.number, centerX, p.y + 36);
// Рука (тянется к мячу или вверх при прыжке)
ctx.strokeStyle = p.skinColor;
ctx.lineWidth = 5;
ctx.lineCap = 'round';
ctx.beginPath();
ctx.moveTo(centerX, p.y + 23);
if (p.hasBall) {
ctx.lineTo(centerX + p.facing * 16, p.y + 34);
} else if (p.vy < 0) {
ctx.lineTo(centerX + p.facing * 10, p.y + 6);
} else {
ctx.lineTo(centerX + p.facing * 10 - legSwing * 0.5, p.y + 38);
}
ctx.stroke();
// Голова
ctx.fillStyle = p.skinColor;
ctx.beginPath();
ctx.arc(centerX, p.y + 10, 10, 0, Math.PI * 2);
ctx.fill();
// Повязка для живых игроков
if (!p.isBot) {
ctx.fillStyle = p.primaryColor;
ctx.fillRect(centerX - 9, p.y + 3, 18, 4);
}
}
function drawBall() {
// Тень мяча на полу
const distToFloor = FLOOR_Y - (ball.y + ball.radius);
const shadowScale = Math.max(0.3, 1 - distToFloor / 320);
ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
ctx.beginPath();
ctx.ellipse(ball.x, FLOOR_Y + 2, 13 * shadowScale, 4 * shadowScale, 0, 0, Math.PI * 2);
ctx.fill();
ctx.save();
ctx.translate(ball.x, ball.y);
ctx.rotate(ball.angle);
// Объёмный градиент мяча
const ballGrad = ctx.createRadialGradient(-4, -4, 2, 0, 0, ball.radius);
ballGrad.addColorStop(0, '#ff9e2c');
ballGrad.addColorStop(0.65, '#e85d04');
ballGrad.addColorStop(1, '#9d3800');
ctx.fillStyle = ballGrad;
ctx.beginPath();
ctx.arc(0, 0, ball.radius, 0, Math.PI * 2);
ctx.fill();
// Чёрные полосы баскетбольного мяча
ctx.strokeStyle = '#1f1300';
ctx.lineWidth = 1.6;
ctx.beginPath();
ctx.moveTo(-ball.radius, 0);
ctx.lineTo(ball.radius, 0);
ctx.moveTo(0, -ball.radius);
ctx.lineTo(0, ball.radius);
ctx.stroke();
ctx.beginPath();
ctx.arc(-ball.radius * 0.7, 0, ball.radius * 0.7, -Math.PI / 3, Math.PI / 3);
ctx.stroke();
ctx.beginPath();
ctx.arc(ball.radius * 0.7, 0, ball.radius * 0.7, (2 * Math.PI) / 3, (4 * Math.PI) / 3);
ctx.stroke();
ctx.restore();
}
function draw() {
ctx.clearRect(0, 0, canvas.width, canvas.height);
drawArena();
drawHoops();
players.forEach(drawPlayer);
drawBall();
// Экран завершения матча
if (gameOver && mainMenu.classList.contains('hidden')) {
ctx.fillStyle = 'rgba(10, 12, 22, 0.82)';
ctx.fillRect(0, 0, canvas.width, canvas.height);
ctx.fillStyle = '#ffd166';
ctx.font = 'bold 42px sans-serif';
ctx.textAlign = 'center';
let winnerText = 'Ничья!';
if (scoreTeam1 > scoreTeam2) winnerText = '🏆 Победила Команда 1!';
if (scoreTeam2 > scoreTeam1) winnerText = '🏆 Победила Команда 2!';
ctx.fillText(winnerText, canvas.width / 2, canvas.height / 2 - 20);
ctx.fillStyle = '#ffffff';
ctx.font = '24px sans-serif';
ctx.fillText(
Финальный счёт: ${scoreTeam1} : ${scoreTeam2} — Нажмите «Меню» сверху,
canvas.width / 2,
canvas.height / 2 + 28
);
}
}
function loop() {
if (!gameOver) {
players.forEach(updatePlayer);
updateBall();
}
draw();
requestAnimationFrame(loop);
}
loop();
