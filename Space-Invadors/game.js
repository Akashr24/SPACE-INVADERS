const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const statusText = document.getElementById('statusText');
const restartButton = document.getElementById('restartButton');
const leftButton = document.getElementById('leftButton');
const rightButton = document.getElementById('rightButton');
const shootButton = document.getElementById('shootButton');

const images = {};
const keys = {};
const stars = [];
const particles = [];
const touchState = { left: false, right: false, shoot: false };

let player;
let bullets = [];
let enemyBullets = [];
let enemies = [];
let boss = null;
let score = 0;
let lives = 3;
let level = 1;
let gameState = 'start';
let animationFrameId = null;
let lastTime = 0;
let enemyFireTimer = 0;
let waveTransitionTimer = 0;
let playerFireCooldown = 0;
let audioContext;

function initAudio() {
  if (!audioContext) {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }
}

function playTone(freq, duration, volume = 0.04) {
  if (!audioContext) {
    initAudio();
  }

  if (!audioContext) {
    return;
  }

  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = 'square';
  oscillator.frequency.value = freq;
  gain.gain.value = volume;
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + duration);
  gain.gain.exponentialRampToValueAtTime(0.00001, audioContext.currentTime + duration);
}

function loadImage(name) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = name;
  });
}

async function preloadAssets() {
  images.background = await loadImage('background.png');
  images.player = await loadImage('player.png');
  images.enemy = await loadImage('enemy.png');
  images.bullet = await loadImage('bullet.png');
  startGame();
}

function createStars() {
  for (let i = 0; i < 80; i += 1) {
    stars.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      size: Math.random() * 2 + 1,
      speed: Math.random() * 1.2 + 0.3,
    });
  }
}

function resetGame() {
  score = 0;
  lives = 3;
  level = 1;
  bullets = [];
  enemyBullets = [];
  enemies = [];
  boss = null;
  particles.length = 0;
  playerFireCooldown = 0;
  enemyFireTimer = 0.8;
  waveTransitionTimer = 0;
  player = {
    x: canvas.width / 2 - 27,
    y: canvas.height - 90,
    width: 54,
    height: 54,
    speed: 360,
  };
  stars.length = 0;
  createStars();
  createEnemies();
  updateStatus();
}

function startGame() {
  resetGame();
  gameState = 'playing';
  lastTime = 0;
  cancelAnimationFrame(animationFrameId);
  animationFrameId = requestAnimationFrame(gameLoop);
}

function createEnemies() {
  enemies = [];

  if (level % 3 === 0) {
    boss = {
      x: canvas.width / 2 - 70,
      y: 40,
      width: 140,
      height: 70,
      hp: 8 + level,
      direction: 1,
      speed: 130 + level * 10,
      scoreValue: 500 + level * 100,
    };
    return;
  }

  const rows = 3 + Math.min(2, level - 1);
  const cols = 5 + Math.min(2, Math.floor((level - 1) / 2));
  const spacingX = 70;
  const spacingY = 60;
  const startX = 70;
  const startY = 60;

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      enemies.push({
        x: startX + col * spacingX,
        y: startY + row * spacingY,
        width: 46,
        height: 36,
        direction: 1,
        speed: 1.3 + level * 0.12 + row * 0.03,
      });
    }
  }
}

function updateStatus() {
  if (gameState === 'gameOver') {
    statusText.textContent = `Game over! Final score ${score}. Press restart to try again.`;
  } else if (gameState === 'paused') {
    statusText.textContent = `Paused • Level ${level} • Lives ${lives} • Score ${score}`;
  } else if (gameState === 'waveClear') {
    statusText.textContent = `Wave clear! Starting level ${level + 1}`;
  } else if (gameState === 'start') {
    statusText.textContent = 'Press space or enter to start your run.';
  } else {
    statusText.textContent = `Level ${level} • Lives ${lives} • Score ${score}`;
  }
}

function spawnParticles(x, y, color) {
  for (let i = 0; i < 10; i += 1) {
    particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 160,
      vy: (Math.random() - 0.5) * 160,
      life: 0.5 + Math.random() * 0.4,
      color,
    });
  }
}

function shoot() {
  if (gameState !== 'playing' || playerFireCooldown > 0) {
    return;
  }

  bullets.push({
    x: player.x + player.width / 2 - 6,
    y: player.y - 12,
    width: 12,
    height: 20,
    speed: 520,
  });
  playerFireCooldown = 0.2;
  playTone(880, 0.08, 0.03);
}

function fireEnemyShot() {
  const target = boss || enemies[Math.floor(Math.random() * enemies.length)];
  if (!target) {
    return;
  }

  enemyBullets.push({
    x: target.x + target.width / 2 - 4,
    y: target.y + target.height - 4,
    width: 8,
    height: 16,
    speed: 240 + level * 20,
  });
  playTone(220, 0.05, 0.015);
}

function updatePlayer(delta) {
  const left = keys['ArrowLeft'] || keys['KeyA'] || touchState.left;
  const right = keys['ArrowRight'] || keys['KeyD'] || touchState.right;

  if (left) {
    player.x -= player.speed * delta;
  }
  if (right) {
    player.x += player.speed * delta;
  }

  player.x = Math.max(0, Math.min(canvas.width - player.width, player.x));

  if (playerFireCooldown > 0) {
    playerFireCooldown -= delta;
  }
}

function updateBullets(delta) {
  for (let i = bullets.length - 1; i >= 0; i -= 1) {
    const bullet = bullets[i];
    bullet.y -= bullet.speed * delta;

    if (bullet.y + bullet.height < 0) {
      bullets.splice(i, 1);
    }
  }

  for (let i = enemyBullets.length - 1; i >= 0; i -= 1) {
    const bullet = enemyBullets[i];
    bullet.y += bullet.speed * delta;

    if (bullet.y > canvas.height) {
      enemyBullets.splice(i, 1);
    }
  }
}

function updateParticles(delta) {
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const p = particles[i];
    p.x += p.vx * delta;
    p.y += p.vy * delta;
    p.life -= delta;
    p.vy += 60 * delta;

    if (p.life <= 0) {
      particles.splice(i, 1);
    }
  }
}

function updateEnemies(delta) {
  let edgeHit = false;

  if (boss) {
    boss.x += boss.direction * boss.speed * delta;
    if (boss.x <= 0 || boss.x + boss.width >= canvas.width) {
      boss.direction *= -1;
    }
  } else {
    for (const enemy of enemies) {
      enemy.x += enemy.direction * enemy.speed * delta * 60;
      if (enemy.x <= 0 || enemy.x + enemy.width >= canvas.width) {
        edgeHit = true;
      }
    }

    if (edgeHit) {
      for (const enemy of enemies) {
        enemy.direction *= -1;
        enemy.y += 24;
      }
    }
  }

  if (!boss && enemies.some((enemy) => enemy.y + enemy.height >= player.y - 10)) {
    loseLife();
  }

  if (boss && boss.y + boss.height >= player.y - 10) {
    loseLife();
  }
}

function loseLife() {
  if (gameState !== 'playing') {
    return;
  }

  lives -= 1;
  spawnParticles(player.x + player.width / 2, player.y + player.height / 2, '#fb923c');
  playTone(140, 0.2, 0.05);
  if (lives <= 0) {
    gameState = 'gameOver';
    updateStatus();
  } else {
    player.x = canvas.width / 2 - 27;
    bullets = [];
    enemyBullets = [];
    enemies = [];
    boss = null;
    createEnemies();
    enemyFireTimer = 0.8;
    updateStatus();
  }
}

function checkCollisions() {
  for (let i = bullets.length - 1; i >= 0; i -= 1) {
    const bullet = bullets[i];

    if (boss) {
      if (
        bullet.x < boss.x + boss.width &&
        bullet.x + bullet.width > boss.x &&
        bullet.y < boss.y + boss.height &&
        bullet.y + bullet.height > boss.y
      ) {
        bullets.splice(i, 1);
        boss.hp -= 1;
        spawnParticles(bullet.x, bullet.y, '#facc15');
        playTone(620, 0.06, 0.03);

        if (boss.hp <= 0) {
          score += boss.scoreValue;
          boss = null;
          gameState = 'waveClear';
          waveTransitionTimer = 1.1;
        }
        updateStatus();
        break;
      }
    }

    for (let j = enemies.length - 1; j >= 0; j -= 1) {
      const enemy = enemies[j];
      if (
        bullet.x < enemy.x + enemy.width &&
        bullet.x + bullet.width > enemy.x &&
        bullet.y < enemy.y + enemy.height &&
        bullet.y + bullet.height > enemy.y
      ) {
        bullets.splice(i, 1);
        enemies.splice(j, 1);
        score += 100;
        spawnParticles(enemy.x + enemy.width / 2, enemy.y + enemy.height / 2, '#22c55e');
        playTone(620, 0.06, 0.03);
        updateStatus();
        break;
      }
    }
  }

  for (let i = enemyBullets.length - 1; i >= 0; i -= 1) {
    const enemyBullet = enemyBullets[i];
    if (
      enemyBullet.x < player.x + player.width &&
      enemyBullet.x + enemyBullet.width > player.x &&
      enemyBullet.y < player.y + player.height &&
      enemyBullet.y + enemyBullet.height > player.y
    ) {
      enemyBullets.splice(i, 1);
      loseLife();
      break;
    }
  }

  for (let i = bullets.length - 1; i >= 0; i -= 1) {
    const bullet = bullets[i];
    for (let j = enemyBullets.length - 1; j >= 0; j -= 1) {
      const enemyBullet = enemyBullets[j];
      if (
        bullet.x < enemyBullet.x + enemyBullet.width &&
        bullet.x + bullet.width > enemyBullet.x &&
        bullet.y < enemyBullet.y + enemyBullet.height &&
        bullet.y + bullet.height > enemyBullet.y
      ) {
        bullets.splice(i, 1);
        enemyBullets.splice(j, 1);
        score += 25;
        spawnParticles(enemyBullet.x, enemyBullet.y, '#fb7185');
        updateStatus();
        break;
      }
    }
  }

  if (!boss && enemies.length === 0 && gameState === 'playing') {
    gameState = 'waveClear';
    waveTransitionTimer = 1.1;
    updateStatus();
  }
}

function drawBackground() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (images.background) {
    ctx.drawImage(images.background, 0, 0, canvas.width, canvas.height);
  } else {
    const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, '#020617');
    gradient.addColorStop(1, '#1d4ed8');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  stars.forEach((star) => {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawPlayer() {
  if (images.player) {
    ctx.drawImage(images.player, player.x, player.y, player.width, player.height);
  } else {
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(player.x, player.y, player.width, player.height);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(player.x + 18, player.y + 10, 18, 12);
  }
}

function drawBullets() {
  bullets.forEach((bullet) => {
    if (images.bullet) {
      ctx.drawImage(images.bullet, bullet.x, bullet.y, bullet.width, bullet.height);
    } else {
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(bullet.x, bullet.y, bullet.width, bullet.height);
    }
  });

  enemyBullets.forEach((bullet) => {
    ctx.fillStyle = '#fb7185';
    ctx.fillRect(bullet.x, bullet.y, bullet.width, bullet.height);
  });
}

function drawEnemies() {
  enemies.forEach((enemy) => {
    if (images.enemy) {
      ctx.drawImage(images.enemy, enemy.x, enemy.y, enemy.width, enemy.height);
    } else {
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(enemy.x, enemy.y, enemy.width, enemy.height);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(enemy.x + 10, enemy.y + 10, 8, 8);
    }
  });

  if (boss) {
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(boss.x, boss.y, boss.width, boss.height);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(boss.x + 20, boss.y + 20, boss.width - 40, 18);
    ctx.font = 'bold 18px Arial';
    ctx.fillText(`Boss HP ${boss.hp}`, boss.x + 16, boss.y + 48);
  }
}

function drawParticles() {
  particles.forEach((p) => {
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawOverlay() {
  if (gameState === 'playing' || gameState === 'paused') {
    return;
  }

  ctx.fillStyle = 'rgba(2, 6, 23, 0.75)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'white';
  ctx.textAlign = 'center';
  ctx.font = 'bold 44px Arial';
  ctx.fillText(gameState === 'gameOver' ? 'GAME OVER' : gameState === 'start' ? 'SPACE INVADERS' : 'WAVE CLEAR', canvas.width / 2, canvas.height / 2 - 24);
  ctx.font = '24px Arial';
  ctx.fillText(gameState === 'gameOver' ? 'Press restart to play again' : gameState === 'start' ? 'Press space or enter to begin' : 'Preparing next wave...', canvas.width / 2, canvas.height / 2 + 16);
  ctx.textAlign = 'left';
}

function gameLoop(timestamp) {
  if (!lastTime) {
    lastTime = timestamp;
  }
  const delta = Math.min((timestamp - lastTime) / 1000, 0.03);
  lastTime = timestamp;

  if (gameState === 'playing') {
    updatePlayer(delta);
    updateBullets(delta);
    updateParticles(delta);
    updateEnemies(delta);
    checkCollisions();

    enemyFireTimer -= delta;
    if (enemyFireTimer <= 0) {
      fireEnemyShot();
      enemyFireTimer = 1.1 - Math.min(0.45, (level - 1) * 0.05) + Math.random() * 0.3;
    }
  } else if (gameState === 'waveClear') {
    waveTransitionTimer -= delta;
    if (waveTransitionTimer <= 0) {
      level += 1;
      createEnemies();
      enemyFireTimer = 0.8;
      gameState = 'playing';
      updateStatus();
    }
  }

  stars.forEach((star) => {
    star.y += star.speed;
    if (star.y > canvas.height) {
      star.y = -4;
      star.x = Math.random() * canvas.width;
    }
  });

  drawBackground();
  drawEnemies();
  drawBullets();
  drawParticles();
  drawPlayer();
  drawOverlay();
  animationFrameId = requestAnimationFrame(gameLoop);
}

document.addEventListener('keydown', (event) => {
  keys[event.code] = true;

  if (event.code === 'Space') {
    event.preventDefault();
    if (gameState === 'start') {
      startGame();
    } else if (gameState === 'playing') {
      shoot();
    }
  }

  if (event.code === 'Enter') {
    event.preventDefault();
    if (gameState === 'gameOver' || gameState === 'start') {
      startGame();
    }
  }

  if (event.code === 'KeyP') {
    event.preventDefault();
    if (gameState === 'playing') {
      gameState = 'paused';
      updateStatus();
    } else if (gameState === 'paused') {
      gameState = 'playing';
      updateStatus();
    }
  }
});

document.addEventListener('keyup', (event) => {
  keys[event.code] = false;
});

function setTouchState(action, isActive) {
  if (action === 'left') {
    touchState.left = isActive;
  } else if (action === 'right') {
    touchState.right = isActive;
  } else if (action === 'shoot') {
    touchState.shoot = isActive;
    if (isActive && gameState === 'playing') {
      shoot();
    }
  }
}

leftButton.addEventListener('pointerdown', () => setTouchState('left', true));
leftButton.addEventListener('pointerup', () => setTouchState('left', false));
leftButton.addEventListener('pointerleave', () => setTouchState('left', false));

rightButton.addEventListener('pointerdown', () => setTouchState('right', true));
rightButton.addEventListener('pointerup', () => setTouchState('right', false));
rightButton.addEventListener('pointerleave', () => setTouchState('right', false));

shootButton.addEventListener('pointerdown', () => setTouchState('shoot', true));
shootButton.addEventListener('pointerup', () => setTouchState('shoot', false));
shootButton.addEventListener('pointerleave', () => setTouchState('shoot', false));

restartButton.addEventListener('click', () => {
  startGame();
});

preloadAssets();
