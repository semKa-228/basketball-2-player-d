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
const FLOOR_Y = 440;
let gameTime = 90;
let gameOver = true;
let timerInterval;
let soundEnabled = true;

// --- ЗВУКОВОЙ СИНТЕЗАТОР (Web Audio API) ---
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;

function playSound(type) {
  if (!soundEnabled) return;
  if (!audioCtx) audioCtx = new AudioCtx();
  if (audioCtx.state === 'suspended') audioCtx.resume();

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  const now = audioCtx.currentTime;

  if (type === 'bounce') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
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
}

soundToggleBtn.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  soundToggleBtn.textContent = soundEnabled ? '🔊 Звук: ВКЛ' : '🔇 Звук: ВЫКЛ';
  if (soundEnabled) playSound('steal');
});

// --- КЛАВИАТУРА И СЕНСОРНОЕ УПРАВЛЕНИЕ ---
const keys = {};
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
});
window.addEventListener('keyup', (e) => (keys[e.code] = false));

// Поддержка мультитача для экранных кнопок
document.querySelectorAll('.t-btn').forEach((btn) => {
  const code = btn.dataset.key;
  const press = (e) => {
    e.preventDefault();
    keys[code] = true;
  };
  const release = (e) => {
    e.preventDefault();
    keys[code] = false;
  };
  btn.addEventListener('touchstart', press, { passive: false });
  btn.addEventListener('touchend', release, { passive: false });
  btn.addEventListener('mousedown', press);
  btn.addEventListener('mouseup', release);
  btn.addEventListener('mouseleave', release);
});

// --- ИГРОВЫЕ ОБЪЕКТЫ ---
const hoops = [
  { x: 55, y: 215, rimX: 90, rimY: 215, rimRadius: 28, side: 'left' },
  { x: 845, y: 215, rimX: 810, rimY: 215, rimRadius: 28, side: 'right' }
];

let players = [];
let scores = { 1: 0, 2: 0 };
let ball = {};

function createPlayer(x, team, isBot, number, jerseyColors, controls, targetHoop) {
  const [primary, secondary] = jerseyColors.split('|');
  return {
    x,
    y: FLOOR_Y - 68,
    width: 34,
    height: 68,
    vx: 0,
    vy: 0,
    speed: isBot ? 4.2 + Math.random() * 0.8 : 5.5,
    jumpPower: -13,
    team,
    isBot,
    number,
    primaryColor: primary,
    secondaryColor: secondary,
    controls,
    targetHoop,
    hasBall: false,
    stealCooldown: 0,
    aiDecisionTimer: 0
  };
}

function initGame() {
  const teamSize = parseInt(teamSizeSelect.value, 10);
  const c1 = color1Select.value;
  const c2 = color2Select.value;

  labelP1.style.color = c1.split('|')[0];
  labelP2.style.color = c2.split('|')[0];

  players = [];
  // Команда 1 (Игрок 1 + боты)
  for (let i = 0; i < teamSize; i++) {
    const isBot = i > 0;
    const startX = 160 + i * 48;
    const controls = isBot ? null : { left: 'KeyA', right: 'KeyD', up: 'KeyW', action: 'KeyS' };
    players.push(createPlayer(startX, 1, isBot, i + 1, c1, controls, hoops[1]));
  }

  // Команда 2 (Игрок 2 + боты)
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
    owner: null,
    scoredCooldown: 0
  };

  scores = { 1: 0, 2: 0 };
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

// --- ИСКУССТВЕННЫЙ ИНТЕЛЛЕКТ ДЛЯ БОТОВ-НАПАРНИКОВ ---
function updateBot(bot) {
  bot.aiDecisionTimer++;
  const distToHoop = Math.abs(bot.x - bot.targetHoop.rimX);

  if (bot.hasBall) {
    // Бежим к кольцу соперника и бросаем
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
    // Если мяч у соперника или свободен — бежим к мячу
    const targetX = ball.owner && ball.owner.team === bot.team
      ? (bot.team === 1 ? 300 + bot.number * 60 : 600 - bot.number * 60)
      : ball.x;

    const diff = targetX - bot.x;
    if (Math.abs(diff) > 20) {
      bot.vx = Math.sign(diff) * bot.speed;
    } else {
      bot.vx *= 0.8;
    }

    // Попытка отбора или перехвата в прыжке
    if (ball.owner && ball.owner.team !== bot.team && bot.stealCooldown === 0) {
      if (Math.hypot(bot.x - ball.owner.x, bot.y - ball.owner.y) < 52) {
        stealBall(bot, ball.owner);
      }
    }
    if (!ball.owner && ball.y < bot.y - 30 && Math.abs(ball.x - bot.x) < 40 && bot.y + bot.height >= FLOOR_Y) {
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
    // Управление живого игрока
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
        if (Math.hypot(p.x - ball.owner.x, p.y - ball.owner.y) < 56) {
          stealBall(p, ball.owner);
        }
      }
    }
  }

  // Физика
  p.vy += GRAVITY;
  p.x += p.vx;
  p.y += p.vy;

  if (p.y + p.height > FLOOR_Y) {
    p.y = FLOOR_Y - p.height;
    p.vy = 0;
  }
  if (p.x < 10) p.x = 10;
  if (p.x + p.width > canvas.width - 10) p.x = canvas.width - 10 - p.width;
}

function shootBall(p) {
  p.hasBall = false;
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
    const offset = p.targetHoop.side === 'right' ? p.width + 5 : -5;
    ball.x = p.x + offset;
    ball.y = p.y + 30 + Math.abs(Math.sin(Date.now() * 0.012)) * 12;
    ball.vx = 0;
    ball.vy = 0;
    return;
}
ball.vy += GRAVITY * 0.85;
ball.x += ball.vx;
ball.y += ball.vy;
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
ball.y > h.y - 70 &&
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
scores[1] += 2;
score1El.textContent = scores[1];
} else {
scores[2] += 2;
score2El.textContent = scores[2];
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
// --- ОТРИСОВКА ---
function draw() {
ctx.clearRect(0, 0, canvas.width, canvas.height);
// Разметка площадки
ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
ctx.lineWidth = 3;
ctx.beginPath();
ctx.moveTo(canvas.width / 2, FLOOR_Y);
ctx.lineTo(canvas.width / 2, canvas.height);
ctx.stroke();
// Кольца
hoops.forEach((h) => {
ctx.fillStyle = '#444';
const poleX = h.side === 'left' ? h.x - 25 : h.x + 15;
ctx.fillRect(poleX, h.y - 30, 10, FLOOR_Y - (h.y - 30));
ctx.fillStyle = '#ffffff';
ctx.strokeStyle = '#d62828';
ctx.lineWidth = 3;
const boardX = h.side === 'left' ? h.x - 10 : h.x;
ctx.fillRect(boardX, h.y - 70, 10, 90);
ctx.strokeRect(boardX, h.y - 70, 10, 90);
ctx.strokeStyle = 'rgba(255,255,255,0.85)';
ctx.lineWidth = 2;
ctx.beginPath();
ctx.moveTo(h.rimX - h.rimRadius + 4, h.rimY);
ctx.lineTo(h.rimX - h.rimRadius + 10, h.rimY + 35);
ctx.lineTo(h.rimX + h.rimRadius - 10, h.rimY + 35);
ctx.lineTo(h.rimX + h.rimRadius - 4, h.rimY);
ctx.stroke();
ctx.strokeStyle = '#ff6b00';
ctx.lineWidth = 5;
ctx.beginPath();
ctx.moveTo(h.rimX - h.rimRadius, h.rimY);
ctx.lineTo(h.rimX + h.rimRadius, h.rimY);
ctx.stroke();
});
// Игроки и баскетбольная форма
players.forEach((p) => {
// Майка (верх)
ctx.fillStyle = p.primaryColor;
ctx.fillRect(p.x, p.y + 18, p.width, 32);
// Боковые полосы на форме
ctx.fillStyle = p.secondaryColor;
ctx.fillRect(p.x, p.y + 18, 4, 32);
ctx.fillRect(p.x + p.width - 4, p.y + 18, 4, 32);
// Шорты (низ)
ctx.fillStyle = p.secondaryColor;
ctx.fillRect(p.x, p.y + 50, p.width, 18);
// Номер на майке
ctx.fillStyle = p.secondaryColor;
ctx.font = 'bold 14px sans-serif';
ctx.textAlign = 'center';
ctx.fillText(p.number, p.x + p.width / 2, p.y + 39);
// Голова
ctx.fillStyle = '#ffdbac';
ctx.beginPath();
ctx.arc(p.x + p.width / 2, p.y + 10, 11, 0, Math.PI * 2);
ctx.fill();
// Повязка на голову для живых игроков (чтобы отличать от ботов)
if (!p.isBot) {
ctx.fillStyle = p.primaryColor;
ctx.fillRect(p.x + 6, p.y + 4, p.width - 12, 4);
}
});
// Мяч
ctx.fillStyle = '#f77f00';
ctx.beginPath();
ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
ctx.fill();
ctx.strokeStyle = '#222';
ctx.lineWidth = 2;
ctx.stroke();
// Итоги матча
if (gameOver && mainMenu.classList.contains('hidden')) {
ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
ctx.fillRect(0, 0, canvas.width, canvas.height);
ctx.fillStyle = '#ffffff';
ctx.font = 'bold 40px sans-serif';
ctx.textAlign = 'center';
let winnerText = 'Ничья!';
if (scores[1] > scores[2]) winnerText = 'Победила Команда 1!';
if (scores[2] > scores[1]) winnerText = 'Победила Команда 2!';
ctx.fillText(winnerText, canvas.width / 2, canvas.height / 2 - 15);
ctx.font = '24px sans-serif';
ctx.fillText(Счёт: ${scores[1]} : ${scores[2]} — Нажмите «Меню» сверху, canvas.width / 2, canvas.height / 2 + 30);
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
