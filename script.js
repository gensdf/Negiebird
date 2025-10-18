const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

// Game state
let gameState = 'mainMenu'; // 'mainMenu', 'menu', 'playing', 'gameOver'
let highScore = localStorage.getItem('flappyHighScore') || 0;
let playerName = localStorage.getItem('playerName') || '';
let playerAvatar = localStorage.getItem('playerAvatar') || '1';
let customImage = localStorage.getItem('customImage') || null;
let leaderboard = JSON.parse(localStorage.getItem('leaderboard') || '[]');
let gameSettings = JSON.parse(localStorage.getItem('gameSettings') || '{"sound": true, "difficulty": "normal", "theme": "day"}');

let bird = {
  x: 50,
  y: 150,
  width: 30,
  height: 30,
  gravity: 0.6,
  lift: -8,
  velocity: 0,
  rotation: 0,
  wingFlap: 0
};

let pipes = [];
let frame = 0;
let score = 0;
let gameOver = false;
let particles = [];
let backgroundOffset = 0;
let groundOffset = 0;

// Game settings
const PIPE_GAP = 120;
const PIPE_SPEED = 2;
const PIPE_WIDTH = 50;

// Audio system
let audioContext;
let sounds = {};

function initAudio() {
  try {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    
    // Create sound effects
    sounds.flap = createTone(200, 0.1, 'sine');
    sounds.score = createTone(400, 0.2, 'square');
    sounds.crash = createTone(150, 0.5, 'sawtooth');
  } catch (e) {
    console.log('Audio not supported');
  }
}

function createTone(frequency, duration, type = 'sine') {
  return function() {
    if (!audioContext) return;
    
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    oscillator.frequency.value = frequency;
    oscillator.type = type;
    
    gainNode.gain.setValueAtTime(0.1, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + duration);
    
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + duration);
  };
}

function playSound(soundName) {
  if (sounds[soundName]) {
    sounds[soundName]();
  }
}

function drawBird() {
  ctx.save();
  ctx.translate(bird.x + bird.width/2, bird.y + bird.height/2);
  ctx.rotate(bird.rotation);
  
  if (customImage) {
    // Draw custom image
    const img = new Image();
    img.src = customImage;
    // Draw the custom image as the bird
    ctx.drawImage(img, -bird.width/2, -bird.height/2, bird.width, bird.height);
  } else {
    // Draw default bird based on selected avatar
    const avatarEmojis = {
      '1': { body: '#FFD700', head: '#FFA500', beak: '#FF8C00' },
      '2': { body: '#8B4513', head: '#654321', beak: '#FFD700' },
      '3': { body: '#FF69B4', head: '#FF1493', beak: '#FFD700' },
      '4': { body: '#87CEEB', head: '#4682B4', beak: '#FFD700' },
      '5': { body: '#000000', head: '#FFFFFF', beak: '#FFD700' },
      '6': { body: '#8B4513', head: '#654321', beak: '#FFD700' }
    };
    
    const colors = avatarEmojis[playerAvatar] || avatarEmojis['1'];
    
    // Bird body
    ctx.fillStyle = colors.body;
    ctx.beginPath();
    ctx.ellipse(0, 0, bird.width/2, bird.height/2, 0, 0, 2 * Math.PI);
    ctx.fill();
    
    // Bird head
    ctx.fillStyle = colors.head;
    ctx.beginPath();
    ctx.ellipse(5, -5, 8, 8, 0, 0, 2 * Math.PI);
    ctx.fill();
    
    // Eye
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.ellipse(8, -8, 3, 3, 0, 0, 2 * Math.PI);
    ctx.fill();
    
    // Beak
    ctx.fillStyle = colors.beak;
    ctx.beginPath();
    ctx.moveTo(12, -5);
    ctx.lineTo(18, -5);
    ctx.lineTo(15, -2);
    ctx.closePath();
    ctx.fill();
    
    // Wing animation
    bird.wingFlap += 0.3;
    const wingOffset = Math.sin(bird.wingFlap) * 3;
    ctx.fillStyle = colors.head;
    ctx.beginPath();
    ctx.ellipse(-3, wingOffset, 6, 8, 0, 0, 2 * Math.PI);
    ctx.fill();
  }
  
  ctx.restore();
}

function drawPipes() {
  pipes.forEach(pipe => {
    // Top pipe
    ctx.fillStyle = "#228B22";
    ctx.fillRect(pipe.x, 0, pipe.width, pipe.top);
    
    // Top pipe cap
    ctx.fillStyle = "#32CD32";
    ctx.fillRect(pipe.x - 5, pipe.top - 20, pipe.width + 10, 20);
    
    // Bottom pipe
    ctx.fillStyle = "#228B22";
    ctx.fillRect(pipe.x, canvas.height - pipe.bottom, pipe.width, pipe.bottom);
    
    // Bottom pipe cap
    ctx.fillStyle = "#32CD32";
    ctx.fillRect(pipe.x - 5, canvas.height - pipe.bottom, pipe.width + 10, 20);
    
    // Pipe highlights
    ctx.fillStyle = "#90EE90";
    ctx.fillRect(pipe.x + 2, 0, 3, pipe.top);
    ctx.fillRect(pipe.x + 2, canvas.height - pipe.bottom, 3, pipe.bottom);
  });
}

function drawBackground() {
  // Sky gradient
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, "#87CEEB");
  gradient.addColorStop(1, "#E0F6FF");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  
  // Moving clouds
  for (let i = 0; i < 3; i++) {
    const cloudX = (backgroundOffset + i * 200) % (canvas.width + 100) - 50;
    const cloudY = 50 + i * 30;
    drawCloud(cloudX, cloudY);
  }
  
  // Ground
  ctx.fillStyle = "#8B4513";
  ctx.fillRect(0, canvas.height - 20, canvas.width, 20);
  
  // Ground texture
  ctx.fillStyle = "#A0522D";
  for (let i = 0; i < canvas.width; i += 20) {
    ctx.fillRect(i + groundOffset, canvas.height - 20, 10, 20);
  }
}

function drawCloud(x, y) {
  ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
  ctx.beginPath();
  ctx.ellipse(x, y, 20, 15, 0, 0, 2 * Math.PI);
  ctx.ellipse(x + 15, y, 25, 20, 0, 0, 2 * Math.PI);
  ctx.ellipse(x + 30, y, 20, 15, 0, 0, 2 * Math.PI);
  ctx.fill();
}

function drawParticles() {
  particles.forEach((particle, index) => {
    ctx.fillStyle = particle.color;
    ctx.globalAlpha = particle.alpha;
    ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
    ctx.globalAlpha = 1;
    
    particle.x += particle.vx;
    particle.y += particle.vy;
    particle.alpha -= 0.02;
    particle.size *= 0.98;
    
    if (particle.alpha <= 0) {
      particles.splice(index, 1);
    }
  });
}

function createParticles(x, y, color = "#FFD700") {
  for (let i = 0; i < 8; i++) {
    particles.push({
      x: x,
      y: y,
      vx: (Math.random() - 0.5) * 4,
      vy: (Math.random() - 0.5) * 4,
      size: Math.random() * 4 + 2,
      alpha: 1,
      color: color
    });
  }
}

function updatePipes() {
  if (frame % 90 === 0) {
    let top = Math.random() * (canvas.height / 2) + 50;
    let bottom = canvas.height - top - PIPE_GAP;
    pipes.push({ x: canvas.width, width: PIPE_WIDTH, top, bottom });
  }

  pipes.forEach(pipe => pipe.x -= PIPE_SPEED);

  // Remove off-screen pipes
  if (pipes.length && pipes[0].x + pipes[0].width < 0) {
    pipes.shift();
    score++;
    document.getElementById("score").textContent = score;
    createParticles(canvas.width / 2, canvas.height / 2, "#00FF00");
    playSound('score');
  }
}

function checkCollision() {
  // Ground collision
  if (bird.y + bird.height >= canvas.height - 20) {
    gameOver = true;
    createParticles(bird.x + bird.width/2, bird.y + bird.height/2, "#FF0000");
    playSound('crash');
    return;
  }
  
  // Ceiling collision
  if (bird.y <= 0) {
    bird.y = 0;
    bird.velocity = 0;
  }
  
  // Pipe collision
  pipes.forEach(pipe => {
    if (
      bird.x + 5 < pipe.x + pipe.width &&
      bird.x + bird.width - 5 > pipe.x &&
      (bird.y + 5 < pipe.top || bird.y + bird.height - 5 > canvas.height - pipe.bottom)
    ) {
      gameOver = true;
      createParticles(bird.x + bird.width/2, bird.y + bird.height/2, "#FF0000");
      playSound('crash');
    }
  });
}

function updateBird() {
  bird.velocity += bird.gravity;
  bird.y += bird.velocity;
  
  // Bird rotation based on velocity
  bird.rotation = Math.min(Math.max(bird.velocity * 0.1, -0.5), 0.5);
  
  // Update background and ground scrolling
  backgroundOffset -= 0.5;
  groundOffset -= 2;
  if (groundOffset <= -20) groundOffset = 0;
}

function drawMenu() {
  // Title
  ctx.fillStyle = "#FFD700";
  ctx.font = "bold 36px Arial";
  ctx.textAlign = "center";
  ctx.fillText("Flappy Bird", canvas.width / 2, 100);
  
  // High score
  ctx.fillStyle = "#FFF";
  ctx.font = "20px Arial";
  ctx.fillText(`High Score: ${highScore}`, canvas.width / 2, 140);
  
  // Instructions
  ctx.fillStyle = "#FFF";
  ctx.font = "16px Arial";
  ctx.fillText("Press SPACE or Click to Start", canvas.width / 2, 200);
  ctx.fillText("Avoid the pipes!", canvas.width / 2, 230);
  
  // Animated bird
  const menuBirdY = 300 + Math.sin(frame * 0.1) * 10;
  ctx.save();
  ctx.translate(canvas.width / 2, menuBirdY);
  ctx.scale(2, 2);
  
  // Draw bird
  ctx.fillStyle = "#FFD700";
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 15, 0, 0, 2 * Math.PI);
  ctx.fill();
  
  ctx.fillStyle = "#FFA500";
  ctx.beginPath();
  ctx.ellipse(5, -5, 8, 8, 0, 0, 2 * Math.PI);
  ctx.fill();
  
  ctx.restore();
}

function drawGameOver() {
  // Semi-transparent overlay
  ctx.fillStyle = "rgba(0,0,0,0.7)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  
  // Game Over text
  ctx.fillStyle = "#FF0000";
  ctx.font = "bold 32px Arial";
  ctx.textAlign = "center";
  ctx.fillText("Game Over!", canvas.width / 2, canvas.height / 2 - 60);
  
  // Player name
  ctx.fillStyle = "#FFD700";
  ctx.font = "20px Arial";
  ctx.fillText(`Good try, ${playerName}!`, canvas.width / 2, canvas.height / 2 - 20);
  
  // Score
  ctx.fillStyle = "#FFF";
  ctx.font = "24px Arial";
  ctx.fillText(`Score: ${score}`, canvas.width / 2, canvas.height / 2 + 20);
  
  // High score
  if (score > highScore) {
    highScore = score;
    localStorage.setItem('flappyHighScore', highScore);
    ctx.fillStyle = "#FFD700";
    ctx.font = "20px Arial";
    ctx.fillText("New High Score!", canvas.width / 2, canvas.height / 2 + 50);
  } else {
    ctx.fillStyle = "#CCC";
    ctx.font = "18px Arial";
    ctx.fillText(`High Score: ${highScore}`, canvas.width / 2, canvas.height / 2 + 50);
  }
  
  // Restart instruction
  ctx.fillStyle = "#FFF";
  ctx.font = "16px Arial";
  ctx.fillText("Press SPACE to Restart", canvas.width / 2, canvas.height / 2 + 90);
}

function startGame() {
  gameState = 'playing';
  bird.y = 150;
  bird.velocity = 0;
  bird.rotation = 0;
  pipes = [];
  particles = [];
  score = 0;
  frame = 0;
  gameOver = false;
  backgroundOffset = 0;
  groundOffset = 0;
  document.getElementById("score").textContent = score;
  
  // Apply difficulty settings
  applyDifficulty();
}

function restartGame() {
  if (gameState === 'gameOver') {
    // Go back to main menu after game over
    showMainMenu();
  } else {
    startGame();
  }
}

function gameLoop() {
  if (gameState === 'mainMenu') {
    // Main menu is handled by HTML/CSS, no canvas drawing needed
    requestAnimationFrame(gameLoop);
    return;
  }
  
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  
  // Draw background
  drawBackground();
  
  if (gameState === 'menu') {
    drawMenu();
    frame++;
    requestAnimationFrame(gameLoop);
    return;
  }
  
  if (gameState === 'playing') {
    drawPipes();
    drawBird();
    drawParticles();
    updateBird();
    updatePipes();
    checkCollision();
    frame++;
    
    if (gameOver) {
      gameState = 'gameOver';
      // Add to leaderboard
      addToLeaderboard(playerName, score);
    }
  }
  
  if (gameState === 'gameOver') {
    drawPipes();
    drawBird();
    drawParticles();
    drawGameOver();
  }
  
  requestAnimationFrame(gameLoop);
}

document.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    e.preventDefault();
    if (gameState === 'menu') {
      startGame();
    } else if (gameState === 'playing') {
      bird.velocity = bird.lift;
      createParticles(bird.x + bird.width/2, bird.y + bird.height/2, "#FFD700");
      playSound('flap');
    } else if (gameState === 'gameOver') {
      restartGame();
    }
  }
});

// Mouse/touch support
canvas.addEventListener("click", (e) => {
  if (gameState === 'menu') {
    startGame();
  } else if (gameState === 'playing') {
    bird.velocity = bird.lift;
    createParticles(bird.x + bird.width/2, bird.y + bird.height/2, "#FFD700");
    playSound('flap');
  } else if (gameState === 'gameOver') {
    restartGame();
  }
});

// Touch support for mobile
canvas.addEventListener("touchstart", (e) => {
  e.preventDefault();
  if (gameState === 'menu') {
    startGame();
  } else if (gameState === 'playing') {
    bird.velocity = bird.lift;
    createParticles(bird.x + bird.width/2, bird.y + bird.height/2, "#FFD700");
    playSound('flap');
  } else if (gameState === 'gameOver') {
    restartGame();
  }
});

// Main Menu Functions
function showMainMenu() {
  document.getElementById('mainMenu').classList.remove('hidden');
  document.getElementById('gameContainer').classList.add('hidden');
  gameState = 'mainMenu';
  
  // Load saved player data
  document.getElementById('playerName').value = playerName;
  document.querySelector(`[data-avatar="${playerAvatar}"]`).classList.add('selected');
  
  // Load custom image if exists
  if (customImage) {
    showImagePreview(customImage);
  }
  
  // Load settings
  document.getElementById('soundToggle').checked = gameSettings.sound;
  document.getElementById('difficultySelect').value = gameSettings.difficulty;
  document.getElementById('themeSelect').value = gameSettings.theme;
}

function hideMainMenu() {
  document.getElementById('mainMenu').classList.add('hidden');
  document.getElementById('gameContainer').classList.remove('hidden');
}

function showLeaderboard() {
  document.getElementById('leaderboardModal').classList.remove('hidden');
  updateLeaderboard();
}

function hideLeaderboard() {
  document.getElementById('leaderboardModal').classList.add('hidden');
}

function showSettings() {
  document.getElementById('settingsModal').classList.remove('hidden');
}

function hideSettings() {
  document.getElementById('settingsModal').classList.add('hidden');
}

function updateLeaderboard() {
  const leaderboardList = document.getElementById('leaderboardList');
  leaderboardList.innerHTML = '';
  
  if (leaderboard.length === 0) {
    leaderboardList.innerHTML = '<p style="text-align: center; color: #666;">No scores yet!</p>';
    return;
  }
  
  leaderboard.slice(0, 10).forEach((entry, index) => {
    const item = document.createElement('div');
    item.className = 'leaderboard-item';
    item.innerHTML = `
      <span class="leaderboard-rank">#${index + 1}</span>
      <span class="leaderboard-name">${entry.name}</span>
      <span class="leaderboard-score">${entry.score}</span>
    `;
    leaderboardList.appendChild(item);
  });
}

function addToLeaderboard(name, score) {
  leaderboard.push({ name, score, date: new Date().toISOString() });
  leaderboard.sort((a, b) => b.score - a.score);
  leaderboard = leaderboard.slice(0, 10); // Keep only top 10
  localStorage.setItem('leaderboard', JSON.stringify(leaderboard));
}

function saveSettings() {
  gameSettings = {
    sound: document.getElementById('soundToggle').checked,
    difficulty: document.getElementById('difficultySelect').value,
    theme: document.getElementById('themeSelect').value
  };
  localStorage.setItem('gameSettings', JSON.stringify(gameSettings));
}

function applyDifficulty() {
  const difficulty = gameSettings.difficulty;
  switch(difficulty) {
    case 'easy':
      bird.gravity = 0.4;
      bird.lift = -6;
      break;
    case 'normal':
      bird.gravity = 0.6;
      bird.lift = -8;
      break;
    case 'hard':
      bird.gravity = 0.8;
      bird.lift = -10;
      break;
  }
}

// Image Upload Functions
function handleImageUpload(event) {
  const file = event.target.files[0];
  if (file) {
    const reader = new FileReader();
    reader.onload = function(e) {
      const imageData = e.target.result;
      customImage = imageData;
      localStorage.setItem('customImage', imageData);
      showImagePreview(imageData);
      
      // Deselect avatar options when custom image is uploaded
      document.querySelectorAll('.avatar-option').forEach(opt => opt.classList.remove('selected'));
    };
    reader.readAsDataURL(file);
  }
}

function showImagePreview(imageData) {
  const preview = document.getElementById('imagePreview');
  const removeBtn = document.getElementById('removeImage');
  
  preview.innerHTML = `<img src="${imageData}" alt="Custom bird">`;
  preview.classList.remove('empty');
  removeBtn.classList.remove('hidden');
}

function removeCustomImage() {
  customImage = null;
  localStorage.removeItem('customImage');
  
  const preview = document.getElementById('imagePreview');
  const removeBtn = document.getElementById('removeImage');
  
  preview.innerHTML = 'No image';
  preview.classList.add('empty');
  removeBtn.classList.add('hidden');
  
  // Reset to default avatar
  document.querySelector(`[data-avatar="${playerAvatar}"]`).classList.add('selected');
}

// Event Listeners for Main Menu
document.addEventListener('DOMContentLoaded', function() {
  // Avatar selection
  document.querySelectorAll('.avatar-option').forEach(option => {
    option.addEventListener('click', function() {
      document.querySelectorAll('.avatar-option').forEach(opt => opt.classList.remove('selected'));
      this.classList.add('selected');
      playerAvatar = this.dataset.avatar;
      localStorage.setItem('playerAvatar', playerAvatar);
      
      // Clear custom image when selecting avatar
      if (customImage) {
        removeCustomImage();
      }
    });
  });
  
  // Image upload
  document.getElementById('imageUpload').addEventListener('change', handleImageUpload);
  document.getElementById('uploadButton').addEventListener('click', function() {
    document.getElementById('imageUpload').click();
  });
  document.getElementById('removeImage').addEventListener('click', removeCustomImage);
  
  // Name input
  document.getElementById('playerName').addEventListener('input', function() {
    playerName = this.value;
    localStorage.setItem('playerName', playerName);
  });
  
  // Start Game button
  document.getElementById('startGame').addEventListener('click', function() {
    if (!playerName.trim()) {
      alert('Please enter your name!');
      return;
    }
    hideMainMenu();
    startGame();
  });
  
  // Leaderboard button
  document.getElementById('showLeaderboard').addEventListener('click', showLeaderboard);
  
  // Settings button
  document.getElementById('showSettings').addEventListener('click', showSettings);
  
  // Modal close buttons
  document.querySelectorAll('.close').forEach(closeBtn => {
    closeBtn.addEventListener('click', function() {
      this.closest('.modal').classList.add('hidden');
    });
  });
  
  // Settings save
  document.getElementById('soundToggle').addEventListener('change', saveSettings);
  document.getElementById('difficultySelect').addEventListener('change', saveSettings);
  document.getElementById('themeSelect').addEventListener('change', saveSettings);
  
  // Close modals when clicking outside
  document.querySelectorAll('.modal').forEach(modal => {
    modal.addEventListener('click', function(e) {
      if (e.target === this) {
        this.classList.add('hidden');
      }
    });
  });
});

// Initialize audio and start the game
initAudio();
showMainMenu();
gameLoop();
