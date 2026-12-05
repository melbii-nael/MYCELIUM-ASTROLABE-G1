const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

const realms = [
  {
    name: 'The Awakening Grove', difficulty: 'Very easy · no timer', time: 0, mistakes: 0,
    colors: ['#17143c', '#251944', '#4b3264'], rings: 2,
    puzzles: [{ name: 'First light', targets: [2, 6], starts: [0, 3], roots: [true, false], rootStarts: [false, true], hint: 'Turn both rings until their notches meet the gold stars. Wake Root 1 and rest Root 2.' }]
  },
  {
    name: 'The Glowing Roots', difficulty: 'Easy · 90 seconds', time: 90, mistakes: 0,
    colors: ['#11263d', '#143747', '#376b67'], rings: 2,
    puzzles: [
      { name: 'The lantern path', targets: [1, 5], starts: [5, 2], roots: [true, false, true], rootStarts: [false, false, false], hint: 'Follow the two gold star marks. Root switches marked with a gold cap should glow.' },
      { name: 'Twin fireflies', targets: [6, 2], starts: [1, 7], roots: [false, true, true], rootStarts: [true, false, false], hint: 'A second star is waiting. Match both rings and the three root markers.' }
    ]
  },
  {
    name: 'The Spore Maze', difficulty: 'Medium · 3 mistakes', time: 105, mistakes: 3,
    colors: ['#252044', '#3b2354', '#70436b'], rings: 3,
    puzzles: [
      { name: 'Dormant crossing', targets: [3, 0, 5], starts: [7, 3, 1], roots: [true, false, true, false], rootStarts: [false, true, false, true], spores: [1], hint: 'The violet-capped root is a dormant spore dead-end. Leave it dark.' },
      { name: 'The quiet maze', targets: [5, 2, 7], starts: [1, 6, 3], roots: [false, true, true, false], rootStarts: [true, false, false, true], spores: [0, 3], hint: 'Avoid the spore-marked ends. A wrong check costs one of your three chances.' }
    ]
  },
  {
    name: 'The EMP Challenge', difficulty: 'Hard · 70 seconds', time: 70, mistakes: 3,
    colors: ['#20143f', '#3d2057', '#704479'], rings: 3, emp: true,
    puzzles: [
      { name: 'Pulse of the deep', targets: [1, 4, 6], starts: [6, 0, 2], roots: [true, false, true, false], rootStarts: [false, true, false, true], hint: 'EMP pulses lock your most recently used root for a moment. Plan around the pulse.' },
      { name: 'Two lights, one pulse', targets: [7, 3, 0], starts: [2, 6, 4], roots: [false, true, true, false], rootStarts: [true, false, false, true], hint: 'The pulse returns between targets. Align the rings while a root is locked.' }
    ]
  },
  {
    name: 'The Final Astrolabe', difficulty: 'Very hard · 60 seconds', time: 60, mistakes: 3,
    colors: ['#181338', '#352049', '#704274'], rings: 4, emp: true,
    puzzles: [
      { name: 'The split constellation', targets: [2, 5, 1, 7], starts: [6, 0, 4, 3], roots: [true, false, true, false, true], rootStarts: [false, true, false, true, false], spores: [1, 3], hint: 'Four rings, split roots, dormant spores, and EMP. Keep the spore paths dark.' },
      { name: 'The last star', targets: [4, 0, 6, 3], starts: [1, 5, 2, 7], roots: [false, true, true, false, true], rootStarts: [true, false, false, true, false], spores: [0, 3], hint: 'One final alignment before dawn. Use the stars on each ring as your guide.' },
      { name: 'Dawn beneath the roots', targets: [0, 3, 5, 2], starts: [5, 7, 1, 6], roots: [true, true, false, false, true], rootStarts: [false, false, true, true, false], spores: [2, 3], hint: 'The forest is nearly awake. Align all four rings and trace the living roots.' }
    ]
  }
];

const screens = ['welcome', 'instructions', 'levels', 'game', 'complete', 'gameover', 'victory'];
const screenElements = Object.fromEntries(screens.map(name => [name, document.getElementById(`screen-${name}`)]));
const levelNames = realms.map(realm => realm.name);
let unlockedLevel = Math.max(1, Number(localStorage.getItem('myceliumUnlocked') || 1));
let currentLevel = 0;
let puzzleIndex = 0;
let rings = [];
let roots = [];
let selectedRing = 0;
let selectedRoot = 0;
let mistakes = 0;
let score = 0;
let realmScore = 0;
let timeLeft = 0;
let lastTick = 0;
let lastUsedRoot = -1;
let lockedRoot = -1;
let lockUntil = 0;
let nextPulse = 0;
let paused = false;
let soundOn = true;
let audioContext = null;
let toastTimeout = 0;
let particles = [];
let stars = [];
let canvasWidth = 0;
let canvasHeight = 0;
let dpr = 1;

function showScreen(name) {
  screens.forEach(screen => screenElements[screen].classList.toggle('hidden', screen !== name));
}

function makeLevelButtons() {
  const list = document.getElementById('level-list');
  list.replaceChildren();
  realms.forEach((realm, index) => {
    const button = document.createElement('button');
    const unlocked = index < unlockedLevel;
    button.className = `level-card${unlocked ? ' unlocked' : ''}`;
    button.disabled = !unlocked;
    button.innerHTML = `<span class="level-number">${index + 1}</span><span class="level-meta"><b>${realm.name}</b><small>${realm.difficulty}</small></span><span class="level-mark">${unlocked ? (index < unlockedLevel - 1 ? '✦' : '↗') : '🔒'}</span>`;
    button.addEventListener('click', () => startLevel(index));
    list.append(button);
  });
}

function startLevel(index) {
  if (index >= unlockedLevel) return;
  currentLevel = index;
  puzzleIndex = 0;
  mistakes = 0;
  realmScore = 0;
  timeLeft = realms[index].time;
  lastTick = performance.now();
  nextPulse = lastTick + 8000;
  lockedRoot = -1;
  lastUsedRoot = -1;
  paused = false;
  showScreen('game');
  document.getElementById('pause-overlay').classList.add('hidden');
  loadPuzzle();
  playSound(440, .12);
}

function loadPuzzle() {
  const realm = realms[currentLevel];
  const puzzle = realm.puzzles[puzzleIndex];
  clearTimeout(toastTimeout);
  document.getElementById('toast').classList.remove('show');
  rings = puzzle.starts.slice();
  roots = puzzle.rootStarts.slice();
  selectedRing = 0;
  selectedRoot = 0;
  lockedRoot = -1;
  lastUsedRoot = -1;
  document.getElementById('hud-level-name').textContent = realm.name;
  document.getElementById('hud-puzzle-name').textContent = puzzle.name;
  document.getElementById('hint-text').textContent = puzzle.hint;
  document.getElementById('emp-status').textContent = '';
  updateHud();
  draw();
}

function updateHud() {
  const timer = document.getElementById('hud-timer');
  timer.textContent = realms[currentLevel].time === 0 ? '∞' : `${Math.ceil(timeLeft)}s`;
  timer.classList.toggle('urgent', timeLeft > 0 && timeLeft <= 15);
  document.getElementById('hud-score').textContent = String(score).padStart(4, '0');
  document.getElementById('hud-progress').textContent = `${puzzleIndex + 1} / ${realms[currentLevel].puzzles.length}`;
  document.getElementById('selected-root-label').textContent = `ROOT ${selectedRoot + 1}`;
}

function rotateRing(amount) {
  if (paused) return;
  rings[selectedRing] = (rings[selectedRing] + amount + 8) % 8;
  playSound(310 + rings[selectedRing] * 24, .045);
  draw();
}

function selectRoot(index) {
  selectedRoot = (index + roots.length) % roots.length;
  updateHud();
}

function toggleRoot(index = selectedRoot) {
  if (paused) return;
  selectRoot(index);
  if (lockedRoot === index && performance.now() < lockUntil) {
    showToast('EMP pulse: this root is temporarily locked.');
    playSound(120, .12);
    return;
  }
  roots[index] = !roots[index];
  lastUsedRoot = index;
  selectRoot(index);
  playSound(roots[index] ? 560 : 250, .07);
  draw();
}

function checkAlignment() {
  if (paused) return;
  const puzzle = realms[currentLevel].puzzles[puzzleIndex];
  const ringsMatch = rings.every((value, index) => value === puzzle.targets[index]);
  const rootsMatch = roots.every((value, index) => value === puzzle.roots[index]);
  if (!ringsMatch || !rootsMatch) {
    mistakes++;
    playSound(145, .2);
    if (realms[currentLevel].mistakes && mistakes >= realms[currentLevel].mistakes) {
      endGame('The forest lost its last guiding spore. Try the alignment again.');
      return;
    }
    const mistakeNote = realms[currentLevel].mistakes ? ` — ${remainingMistakes()} mistake${remainingMistakes() === 1 ? '' : 's'} left` : '';
    showToast(!ringsMatch ? `Not quite aligned${mistakeNote}. Follow each gold star.` : `The roots need another look${mistakeNote}.`);
    return;
  }
  const speedBonus = timeLeft > 0 ? Math.max(0, Math.floor(timeLeft * 3)) : 0;
  const points = 100 + speedBonus + Math.max(0, 30 - mistakes * 10);
  score += points;
  realmScore += points;
  playSound(740, .15);
  burst(canvasWidth / 2, canvasHeight / 2, 30);
  if (puzzleIndex < realms[currentLevel].puzzles.length - 1) {
    puzzleIndex++;
    showToast(`Star path restored! +${points} points — the next constellation awaits.`);
    setTimeout(() => {
      if (screenElements.game.classList.contains('hidden')) return;
      loadPuzzle();
    }, 850);
  } else {
    setTimeout(() => {
      if (!screenElements.game.classList.contains('hidden')) completeLevel();
    }, 500);
  }
}

function remainingMistakes() {
  return Math.max(0, realms[currentLevel].mistakes - mistakes);
}

function completeLevel() {
  const starsEarned = timeLeft === 0 ? 3 : timeLeft > realms[currentLevel].time * .45 ? 3 : timeLeft > realms[currentLevel].time * .2 ? 2 : 1;
  const nextUnlock = Math.min(realms.length, currentLevel + 2);
  unlockedLevel = Math.max(unlockedLevel, nextUnlock);
  localStorage.setItem('myceliumUnlocked', String(unlockedLevel));
  document.getElementById('complete-title').textContent = currentLevel === 4 ? 'The forest is awake' : 'A path awakens';
  document.getElementById('complete-message').textContent = `You restored ${realms[currentLevel].puzzles.length} star path${realms[currentLevel].puzzles.length > 1 ? 's' : ''} in ${realms[currentLevel].name}. The next realm is now open.`;
  document.getElementById('complete-score').textContent = `+${realmScore}`;
  document.getElementById('complete-stars').textContent = `${'✦ '.repeat(starsEarned)}${'✧ '.repeat(3 - starsEarned)}`;
  const nextButton = document.getElementById('next-level-button');
  nextButton.innerHTML = currentLevel === 4 ? 'See your victory <span>✦</span>' : 'Continue <span>→</span>';
  nextButton.onclick = () => currentLevel === 4 ? showVictory() : startLevel(currentLevel + 1);
  showScreen('complete');
}

function showVictory() {
  document.getElementById('victory-score').textContent = String(score).padStart(4, '0');
  showScreen('victory');
  playSound(880, .35);
}

function endGame(message) {
  paused = false;
  document.getElementById('gameover-message').textContent = message;
  document.getElementById('gameover-title').textContent = timeLeft <= 0 && realms[currentLevel].time ? 'Dawn came too soon' : 'The path has gone quiet';
  showScreen('gameover');
}

function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove('show'), 2200);
}

function togglePause() {
  if (screenElements.game.classList.contains('hidden')) return;
  paused = !paused;
  document.getElementById('pause-overlay').classList.toggle('hidden', !paused);
  document.getElementById('pause-button').textContent = paused ? '▶' : 'Ⅱ';
  document.getElementById('pause-button').setAttribute('aria-label', paused ? 'Resume game' : 'Pause game');
  lastTick = performance.now();
}

function restartLevel() {
  if (!screenElements.game.classList.contains('hidden')) retryCurrentLevel();
}

function retryCurrentLevel() {
  score = Math.max(0, score - realmScore);
  startLevel(currentLevel);
}

function playSound(frequency, duration) {
  if (!soundOn) return;
  try {
    audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === 'suspended') audioContext.resume();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(.055, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + duration);
  } catch (error) {
    console.warn('Sound could not be played:', error);
  }
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvasWidth = rect.width;
  canvasHeight = rect.height;
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  stars = Array.from({ length: 75 }, () => ({ x: Math.random() * canvasWidth, y: Math.random() * canvasHeight, size: Math.random() * 1.7 + .25, phase: Math.random() * Math.PI * 2 }));
  draw();
}

function roundedRect(x, y, width, height, radius) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
}

function drawBackground(time) {
  const realm = realms[currentLevel] || realms[0];
  const gradient = ctx.createLinearGradient(0, 0, canvasWidth, canvasHeight);
  gradient.addColorStop(0, realm.colors[0]);
  gradient.addColorStop(.58, realm.colors[1]);
  gradient.addColorStop(1, realm.colors[2]);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  const glow = ctx.createRadialGradient(canvasWidth * .5, canvasHeight * .54, 15, canvasWidth * .5, canvasHeight * .54, canvasWidth * .58);
  glow.addColorStop(0, 'rgba(177,130,255,.14)');
  glow.addColorStop(1, 'rgba(13,11,36,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  stars.forEach(star => {
    const alpha = .3 + (Math.sin(time * .001 + star.phase) + 1) * .28;
    ctx.fillStyle = `rgba(225,220,255,${alpha})`;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
    ctx.fill();
  });
  drawRoots();
  drawMushrooms(time);
}

function drawRoots() {
  ctx.save();
  ctx.lineWidth = 2;
  for (let side = 0; side < 2; side++) {
    const startX = side === 0 ? 0 : canvasWidth;
    ctx.beginPath();
    ctx.moveTo(startX, canvasHeight * .39);
    ctx.bezierCurveTo(canvasWidth * (side === 0 ? .12 : .88), canvasHeight * .46, canvasWidth * (side === 0 ? .05 : .95), canvasHeight * .74, side === 0 ? 0 : canvasWidth, canvasHeight * .8);
    ctx.strokeStyle = 'rgba(119,240,172,.16)';
    ctx.shadowColor = '#7ce9a9';
    ctx.shadowBlur = 12;
    ctx.stroke();
  }
  ctx.restore();
}

function drawMushrooms(time) {
  const mushrooms = [
    { x: .08, y: .79, scale: .8, color: '#91efb5' }, { x: .16, y: .9, scale: .58, color: '#d3a9ff' },
    { x: .88, y: .82, scale: .78, color: '#9af3c1' }, { x: .94, y: .93, scale: .52, color: '#c49ef0' },
    { x: .05, y: .96, scale: .45, color: '#b3e8c1' }, { x: .84, y: .97, scale: .42, color: '#d4a0ed' }
  ];
  mushrooms.forEach(m => {
    const x = canvasWidth * m.x;
    const baseY = canvasHeight * m.y;
    const size = m.scale * Math.min(canvasWidth, canvasHeight) * .12;
    const pulse = 1 + Math.sin(time * .002 + x) * .035;
    ctx.save();
    ctx.translate(x, baseY);
    ctx.scale(pulse, pulse);
    ctx.shadowColor = m.color;
    ctx.shadowBlur = 22;
    ctx.fillStyle = 'rgba(185,221,194,.75)';
    roundedRect(-size * .09, -size * .52, size * .18, size * .52, size * .06);
    ctx.fill();
    ctx.fillStyle = m.color;
    ctx.beginPath();
    ctx.ellipse(0, -size * .48, size * .45, size * .25, 0, Math.PI, 0);
    ctx.quadraticCurveTo(size * .38, -size * .18, 0, -size * .22);
    ctx.quadraticCurveTo(-size * .38, -size * .18, -size * .45, -size * .48);
    ctx.fill();
    ctx.restore();
  });
}

function draw(time = performance.now()) {
  if (!canvasWidth || !canvasHeight) return;
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  drawBackground(time);
  if (!screenElements.game.classList.contains('hidden')) drawAstrolabe(time);
  drawParticles();
}

function drawAstrolabe(time) {
  const compact = canvasWidth < 650;
  const centerX = canvasWidth / 2;
  const centerY = canvasHeight * (compact ? .51 : .54);
  const maxRadius = Math.min(canvasWidth * (compact ? .35 : .27), canvasHeight * .28);
  const ringGap = Math.min(25, maxRadius / (rings.length + .4));
  const baseRadius = maxRadius - (rings.length - 1) * ringGap;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Root threads first: only active routes carry the bioluminescent glow.
  roots.forEach((active, index) => {
    const angle = -Math.PI / 2 + index * Math.PI * 2 / roots.length;
    const sx = centerX + Math.cos(angle) * (baseRadius + ringGap * .25);
    const sy = centerY + Math.sin(angle) * (baseRadius + ringGap * .25);
    const ex = centerX + Math.cos(angle) * (maxRadius + 16);
    const ey = centerY + Math.sin(angle) * (maxRadius + 16);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo((sx + ex) / 2 + Math.sin(angle) * 15, (sy + ey) / 2 - Math.cos(angle) * 15, ex, ey);
    ctx.strokeStyle = active ? 'rgba(132,255,180,.78)' : 'rgba(144,131,185,.24)';
    ctx.lineWidth = active ? 2.4 : 1.2;
    ctx.shadowColor = active ? '#7affad' : 'transparent';
    ctx.shadowBlur = active ? 13 : 0;
    ctx.stroke();
    ctx.shadowBlur = 0;
    const spore = puzzle.spores && puzzle.spores.includes(index);
    ctx.beginPath();
    ctx.arc(ex, ey, 7, 0, Math.PI * 2);
    ctx.fillStyle = spore ? '#a674d5' : active ? '#9dffc0' : '#554b76';
    ctx.fill();
    ctx.strokeStyle = index === selectedRoot ? '#fff1aa' : 'rgba(230,220,255,.55)';
    ctx.lineWidth = index === selectedRoot ? 2 : 1;
    ctx.stroke();
    ctx.fillStyle = '#ede7ff';
    ctx.font = '9px DM Sans, sans-serif';
    ctx.fillText(`R${index + 1} · ${puzzle.roots[index] ? 'ON' : 'OFF'}`, ex, ey > centerY ? ey - 17 : ey + 19);
    ctx.beginPath();
    ctx.arc(ex + 10, ey - 10, 2.3, 0, Math.PI * 2);
    ctx.fillStyle = puzzle.roots[index] ? '#ffe29a' : '#a99bcf';
    ctx.fill();
    if (lockedRoot === index && time < lockUntil) {
      ctx.beginPath();
      ctx.arc(ex, ey, 12, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,155,221,.9)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  });

  for (let index = rings.length - 1; index >= 0; index--) {
    const radius = baseRadius + (rings.length - 1 - index) * ringGap;
    const angleStep = Math.PI * 2 / 8;
    const selected = index === selectedRing;
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.strokeStyle = selected ? 'rgba(166,255,198,.8)' : 'rgba(205,190,255,.45)';
    ctx.lineWidth = selected ? 2.5 : 1.5;
    ctx.shadowColor = selected ? '#82ffae' : '#ac93ee';
    ctx.shadowBlur = selected ? 12 : 5;
    ctx.stroke();
    ctx.shadowBlur = 0;
    for (let notch = 0; notch < 8; notch++) {
      const angle = -Math.PI / 2 + notch * angleStep;
      const inner = radius - (notch % 2 === 0 ? 7 : 4);
      const outer = radius + (notch % 2 === 0 ? 7 : 4);
      ctx.beginPath();
      ctx.moveTo(centerX + Math.cos(angle) * inner, centerY + Math.sin(angle) * inner);
      ctx.lineTo(centerX + Math.cos(angle) * outer, centerY + Math.sin(angle) * outer);
      ctx.strokeStyle = notch % 2 === 0 ? 'rgba(230,219,255,.75)' : 'rgba(199,184,239,.42)';
      ctx.lineWidth = notch % 2 === 0 ? 1.6 : 1;
      ctx.stroke();
    }
    // A small moon marks the ring's current sector; the gold star marks its goal.
    const currentAngle = -Math.PI / 2 + rings[index] * angleStep;
    ctx.beginPath();
    ctx.arc(centerX + Math.cos(currentAngle) * radius, centerY + Math.sin(currentAngle) * radius, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = selected ? '#9dffc1' : '#cbb8fb';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.shadowBlur = 0;
    const targetAngle = -Math.PI / 2 + puzzle.targets[index] * angleStep;
    drawStar(centerX + Math.cos(targetAngle) * radius, centerY + Math.sin(targetAngle) * radius, 5.5, '#ffe29a');
    ctx.fillStyle = '#e5def9';
    ctx.font = `600 ${compact ? 8 : 9}px DM Sans, sans-serif`;
    ctx.fillText(`RING ${index + 1}`, centerX, centerY - radius + 14);
  }
  ctx.beginPath();
  ctx.arc(centerX, centerY, baseRadius - ringGap * .8, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(17,14,43,.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(193,175,255,.23)';
  ctx.stroke();
  drawStar(centerX, centerY, 12 + Math.sin(time * .003) * 1.5, '#b8ffd0');
  ctx.fillStyle = '#d7ccef';
  ctx.font = '8px DM Sans, sans-serif';
  ctx.fillText('MYCELIUM', centerX, centerY + 25);
  ctx.restore();
}

function drawStar(x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-Math.PI / 2);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? size : size * .42;
    const angle = i * Math.PI / 5;
    ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 12;
  ctx.fill();
  ctx.restore();
}

function burst(x, y, amount) {
  for (let i = 0; i < amount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 25 + Math.random() * 85;
    particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: .8 + Math.random() * .8, maxLife: 1.6, size: 1 + Math.random() * 3 });
  }
}

function drawParticles() {
  const dt = 1 / 60;
  particles = particles.filter(p => p.life > 0);
  particles.forEach(p => {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = '#adffcb';
    ctx.shadowColor = '#8dffbd';
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
}

function handleCanvasClick(event) {
  if (screenElements.game.classList.contains('hidden') || paused) return;
  const rect = canvas.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  const centerX = canvasWidth / 2;
  const centerY = canvasHeight * (canvasWidth < 650 ? .51 : .54);
  const compact = canvasWidth < 650;
  const maxRadius = Math.min(canvasWidth * (compact ? .35 : .27), canvasHeight * .28);
  const ringGap = Math.min(25, maxRadius / (rings.length + .4));
  const baseRadius = maxRadius - (rings.length - 1) * ringGap;
  const distance = Math.hypot(x - centerX, y - centerY);
  for (let index = 0; index < rings.length; index++) {
    const radius = baseRadius + (rings.length - 1 - index) * ringGap;
    if (Math.abs(distance - radius) < ringGap * .47) {
      selectedRing = index;
      const clickAngle = (Math.atan2(y - centerY, x - centerX) + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2);
      const sector = Math.round(clickAngle / (Math.PI * 2) * 8) % 8;
      rings[index] = sector;
      updateHud();
      draw();
      return;
    }
  }
  roots.forEach((_, index) => {
    const angle = -Math.PI / 2 + index * Math.PI * 2 / roots.length;
    const ex = centerX + Math.cos(angle) * (maxRadius + 16);
    const ey = centerY + Math.sin(angle) * (maxRadius + 16);
    if (Math.hypot(x - ex, y - ey) < 19) toggleRoot(index);
  });
}

function update(time) {
  const dt = Math.min((time - lastTick) / 1000, .1);
  lastTick = time;
  if (!paused && !screenElements.game.classList.contains('hidden')) {
    const realm = realms[currentLevel];
    if (realm.time > 0) {
      timeLeft -= dt;
      if (timeLeft <= 0) {
        timeLeft = 0;
        updateHud();
        endGame('The last starlight faded before the constellation was complete. Restart the realm and try again.');
      } else updateHud();
    }
    if (realm.emp && time >= nextPulse) {
      if (lastUsedRoot >= 0) {
        lockedRoot = lastUsedRoot;
        lockUntil = time + 2600;
        document.getElementById('emp-status').textContent = `⚡ Root ${lockedRoot + 1} locked briefly`;
        playSound(90, .22);
      } else {
        document.getElementById('emp-status').textContent = '⚡ EMP pulse — next root may be locked';
      }
      nextPulse = time + 13000;
    }
    if (lockedRoot >= 0 && time >= lockUntil) {
      lockedRoot = -1;
      document.getElementById('emp-status').textContent = '';
    }
  }
  draw(time);
  requestAnimationFrame(update);
}

document.getElementById('start-button').addEventListener('click', () => showScreen('instructions'));
document.getElementById('to-levels-button').addEventListener('click', () => { makeLevelButtons(); showScreen('levels'); });
document.getElementById('back-instructions-button').addEventListener('click', () => showScreen('instructions'));
document.getElementById('pause-button').addEventListener('click', togglePause);
document.getElementById('resume-button').addEventListener('click', togglePause);
document.getElementById('restart-button').addEventListener('click', restartLevel);
document.getElementById('levels-button').addEventListener('click', () => { paused = false; makeLevelButtons(); showScreen('levels'); });
document.getElementById('turn-left').addEventListener('click', () => rotateRing(-1));
document.getElementById('turn-right').addEventListener('click', () => rotateRing(1));
document.getElementById('toggle-root-button').addEventListener('click', () => toggleRoot());
document.getElementById('check-button').addEventListener('click', checkAlignment);
document.getElementById('retry-button').addEventListener('click', retryCurrentLevel);
document.getElementById('gameover-levels-button').addEventListener('click', () => { makeLevelButtons(); showScreen('levels'); });
document.getElementById('complete-levels-button').addEventListener('click', () => { makeLevelButtons(); showScreen('levels'); });
document.getElementById('victory-levels-button').addEventListener('click', () => { makeLevelButtons(); showScreen('levels'); });
document.getElementById('victory-replay-button').addEventListener('click', () => { score = 0; startLevel(0); });
document.getElementById('sound-button').addEventListener('click', event => {
  soundOn = !soundOn;
  event.currentTarget.textContent = soundOn ? '♫' : '♪';
  event.currentTarget.setAttribute('aria-label', soundOn ? 'Turn sound off' : 'Turn sound on');
});
canvas.addEventListener('click', handleCanvasClick);
window.addEventListener('resize', resizeCanvas);
window.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowDown' || event.code === 'Space') {
    if (!screenElements.game.classList.contains('hidden')) event.preventDefault();
  }
  if (screenElements.game.classList.contains('hidden')) return;
  if (event.key === 'ArrowLeft') rotateRing(-1);
  if (event.key === 'ArrowRight') rotateRing(1);
  if (event.key === 'ArrowUp') { selectedRing = (selectedRing + 1) % rings.length; draw(); }
  if (event.key === 'ArrowDown') { selectedRing = (selectedRing - 1 + rings.length) % rings.length; draw(); }
  if (event.code === 'Space') toggleRoot();
  if (event.key.toLowerCase() === 'p') togglePause();
  if (event.key.toLowerCase() === 'r') restartLevel();
  if (event.key === 'Enter' && !paused) checkAlignment();
});

resizeCanvas();
requestAnimationFrame(update);
