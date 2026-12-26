const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const score1El = document.getElementById('score1');
const score2El = document.getElementById('score2');
const timerEl = document.getElementById('timer');
const restartBtn = document.getElementById('restartBtn');

const GRAVITY = 0.55;
const FLOOR_Y = 430;
let gameTime = 90; // 90 секунд
let gameOver = false;
let timerInterval;

// Состояние клавиш
const keys = {};
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
});
window.addEventListener('keyup', (e) => (keys[e.code] = false));

// Кольца
const hoops = [
  { x: 60, y: 210, rimX: 95, rimY: 210, rimRadius: 28, side: 'left' },
  { x: 840, y: 210, rimX: 805, rimY: 210, rimRadius: 28, side: 'right' }
];

// Игроки
function createPlayer(x, color, controls, targetHoop) {
  return {
    x,
    y: FLOOR_Y - 70,
    width: 36,
    height: 70,
    vx: 0,
    vy: 0,
    speed: 5.5,
    jumpPower: -13,
    color,
    controls,
    targetHoop,
    score: 0,
    hasBall: false,
    stealCooldown: 0
  };
}

let p1, p2, ball;

function initGame() {
  p1 = createPlayer(220, '#2b7de9', { left: 'KeyA', right: 'KeyD', up: 'KeyW', action: 'KeyS' }, hoops[1]);
  p2 = createPlayer(644, '#e63946', { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', action: 'ArrowDown' }, hoops[0]);

  ball = {
    x: canvas.width / 2,
    y: 150,
    radius: 14,
    vx: 0,
    vy: 0,
    owner: null,
    lastTouch: null,
    scoredCooldown: 0
  };

  gameTime = 90;
  gameOver = false;
  score1El.textContent = '0';
  score2El.textContent = '0';
  restartBtn.classList.add('hidden');

  clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    if (!gameOver) {
      gameTime--;
      updateTimerDisplay();
      if (gameTime <= 0) {
        endGame();
      }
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
  restartBtn.classList.remove('hidden');
}

restartBtn.addEventListener('click', initGame);

// Логика игрока
function updatePlayer(p, opponent) {
  if (p.stealCooldown > 0) p.stealCooldown--;

  // Движение влево/вправо
  if (keys[p.controls.left]) {
    p.vx = -p.speed;
  } else if (keys[p.controls.right]) {
    p.vx = p.speed;
  } else {
    p.vx *= 0.8;
  }

  // Прыжок
  if (keys[p.controls.up] && p.y + p.height >= FLOOR_Y) {
    p.vy = p.jumpPower;
  }

  // Действие: бросок или отбор мяча
  if (keys[p.controls.action]) {
    if (p.hasBall) {
      shootBall(p);
    } else if (opponent.hasBall && p.stealCooldown === 0) {
      const dist = Math.hypot(p.x - opponent.x, p.y - opponent.y);
      if (dist < 55) {
        opponent.hasBall = false;
        p.hasBall = true;
        ball.owner = p;
        ball.lastTouch = p;
        opponent.stealCooldown = 40;
        p.stealCooldown = 30;
      }
    }
  }

  // Физика игрока
  p.vy += GRAVITY;
  p.x += p.vx;
  p.y += p.vy;

  // Пол
  if (p.y + p.height > FLOOR_Y) {
    p.y = FLOOR_Y - p.height;
    p.vy = 0;
  }

  // Стены
  if (p.x < 10) p.x = 10;
  if (p.x + p.width > canvas.width - 10) p.x = canvas.width - 10 - p.width;
}

// Бросок мяча по дуге к кольцу соперника
function shootBall(p) {
  p.hasBall = false;
  ball.owner = null;
  ball.lastTouch = p;
  p.stealCooldown = 25;

  const targetX = p.targetHoop.rimX;
  const targetY = p.targetHoop.rimY - 30;
  const dx = targetX - ball.x;
  const dy = targetY - ball.y;

  // Расчёт траектории броска
  const flightTime = 42;
  ball.vx = dx / flightTime;
  ball.vy = (dy - 0.5 * GRAVITY * flightTime * flightTime) / flightTime;
}

// Физика мяча
function updateBall() {
  if (ball.scoredCooldown > 0) ball.scoredCooldown--;

  if (ball.owner) {
    const p = ball.owner;
    const offset = p.targetHoop.side === 'right' ? p.width + 6 : -6;
    ball.x = p.x + offset;
    // Лёгкий дриблинг на месте
    ball.y = p.y + 32 + Math.abs(Math.sin(Date.now() * 0.012)) * 12;
    ball.vx = 0;
    ball.vy = 0;
    return;
  }

  // Свободный полёт мяча
  ball.vy += GRAVITY * 0.85;
  ball.x += ball.vx;
  ball.y += ball.vy;

  // Отскок от пола
  if (ball.y + ball.radius > FLOOR_Y) {
    ball.y = FLOOR_Y - ball.radius;
    ball.vy = -ball.vy * 0.72;
    ball.vx *= 0.92;
  }

  // Отскок от стен и потолка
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

  // Столкновение со щитами и дужками колец
  hoops.forEach((h) => {
    // Щит
    const boardX = h.side === 'left' ? h.x - 10 : h.x;
    if (
      ball.x + ball.radius > boardX &&
      ball.x - ball.radius < boardX + 10 &&
      ball.y > h.y - 70 &&
      ball.y < h.y + 20
    ) {
      ball.vx = -ball.vx * 0.65;
      ball.x = h.side === 'left' ? boardX + 10 + ball.radius : boardX - ball.radius;
    }

    // Передний и задний край кольца (точки отскока)
    const edges = [h.rimX - h.rimRadius, h.rimX + h.rimRadius];
    edges.forEach((ex) => {
      const dist = Math.hypot(ball.x - ex, ball.y - h.rimY);
      if (dist < ball.radius + 4) {
        const angle = Math.atan2(ball.y - h.rimY, ball.x - ex);
        const speed = Math.hypot(ball.vx, ball.vy) * 0.65;
        ball.vx = Math.cos(angle) * speed;
        ball.vy = Math.sin(angle) * speed;
      }
    });

    // Проверка гола (мяч летит сверху вниз сквозь центр кольца)
    if (
      ball.scoredCooldown === 0 &&
      ball.vy > 0 &&
      Math.abs(ball.x - h.rimX) < h.rimRadius - 6 &&
      Math.abs(ball.y - h.rimY) < 10
    ) {
      ball.scoredCooldown = 50;
      if (h.side === 'right') {
        p1.score += 2;
        score1El.textContent = p1.score;
      } else {
        p2.score += 2;
        score2El.textContent = p2.score;
      }
    }
  });

  // Подбор мяча игроками
  [p1, p2].forEach((p) => {
    if (p.stealCooldown === 0 && ball.scoredCooldown < 35) {
      if (
        ball.x + ball.radius > p.x &&
        ball.x - ball.radius < p.x + p.width &&
        ball.y + ball.radius > p.y &&
        ball.y - ball.radius < p.y + p.height
      ) {
        ball.owner = p;
        p.hasBall = true;
        ball.lastTouch = p;
      }
    }
  });
}

// Отрисовка
function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Разметка паркета
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(canvas.width / 2, FLOOR_Y);
  ctx.lineTo(canvas.width / 2, canvas.height);
  ctx.stroke();

  // Отрисовка колец
  hoops.forEach((h) => {
    // Стойка
    ctx.fillStyle = '#444';
    const poleX = h.side === 'left' ? h.x - 25 : h.x + 15;
    ctx.fillRect(poleX, h.y - 30, 10, FLOOR_Y - (h.y - 30));

    // Щит
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#d62828';
    ctx.lineWidth = 3;
    const boardX = h.side === 'left' ? h.x - 10 : h.x;
    ctx.fillRect(boardX, h.y - 70, 10, 90);
    ctx.strokeRect(boardX, h.y - 70, 10, 90);

    // Сетка
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(h.rimX - h.rimRadius + 4, h.rimY);
    ctx.lineTo(h.rimX - h.rimRadius + 10, h.rimY + 35);
    ctx.lineTo(h.rimX + h.rimRadius - 10, h.rimY + 35);
    ctx.lineTo(h.rimX + h.rimRadius - 4, h.rimY);
    ctx.stroke();

    // Кольцо
    ctx.strokeStyle = '#ff6b00';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(h.rimX - h.rimRadius, h.rimY);
    ctx.lineTo(h.rimX + h.rimRadius, h.rimY);
    ctx.stroke();
  });

  // Игроки
  [p1, p2].forEach((p) => {
    // Тело
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y + 18, p.width, p.height - 18);

    // Голова
    ctx.fillStyle = '#ffdbac';
    ctx.beginPath();
    ctx.arc(p.x + p.width / 2, p.y + 10, 12, 0, Math.PI * 2);
    ctx.fill();
  });

  // Мяч
  ctx.fillStyle = '#f77f00';
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Экран конца игры
  if (gameOver) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    let winnerText = 'Ничья!';
    if (p1.score > p2.score) winnerText = 'Победил Синий игрок!';
    if (p2.score > p1.score) winnerText = 'Победил Красный игрок!';

    ctx.fillText(winnerText, canvas.width / 2, canvas.height / 2 - 10);
    ctx.font = '24px sans-serif';
    ctx.fillText(`Финальный счёт: ${p1.score} : ${p2.score}`, canvas.width / 2, canvas.height / 2 + 35);
  }
}

// Главный игровой цикл
function loop() {
  if (!gameOver) {
    updatePlayer(p1, p2);
    updatePlayer(p2, p1);
    updateBall();
  }
  draw();
  requestAnimationFrame(loop);
}

initGame();
loop();
