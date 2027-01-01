(() => {
  'use strict';

  const Core = globalThis.NovaCore;
  if (!Core) {
    return;
  }

  const byId = (id) => document.getElementById(id);
  const elements = {
    app: byId('app'),
    scene: byId('scene'),
    video: byId('camera-video'),
    targets: byId('targets'),
    effects: byId('effects'),
    crosshair: byId('crosshair'),
    blaster: byId('blaster'),
    notice: byId('scene-notice'),
    hud: byId('hud'),
    score: byId('score'),
    time: byId('time'),
    level: byId('level'),
    pauseButton: byId('pause-button'),
    fireButton: byId('fire-button'),
    menu: byId('menu'),
    startButton: byId('start-button'),
    cameraToggle: byId('camera-toggle'),
    menuHighScore: byId('menu-high-score'),
    pauseScreen: byId('pause-screen'),
    resumeButton: byId('resume-button'),
    quitButton: byId('quit-button'),
    gameOver: byId('game-over'),
    finalScore: byId('final-score'),
    finalAccuracy: byId('final-accuracy'),
    finalHighScore: byId('final-high-score'),
    restartButton: byId('restart-button'),
    homeButton: byId('home-button'),
    toast: byId('toast')
  };

  const HIGH_SCORE_KEY = 'nova-arena-ar-high-score';
  let cameraStream = null;
  let cameraRequestId = 0;
  let audioContext = null;
  let toastTimer = null;
  let state = createState();

  function readHighScore() {
    try {
      return Math.max(0, Number(localStorage.getItem(HIGH_SCORE_KEY)) || 0);
    } catch {
      return 0;
    }
  }

  function saveHighScore(value) {
    try {
      localStorage.setItem(HIGH_SCORE_KEY, String(value));
    } catch {
      return;
    }
  }

  function createState() {
    return {
      status: 'idle',
      score: 0,
      combo: 0,
      shots: 0,
      hits: 0,
      timeLeft: Core.ROUND_SECONDS,
      level: 1,
      targets: [],
      nextTargetId: 1,
      spawnIn: 0,
      lastFrame: 0,
      aim: { x: 0, y: 0 },
      highScore: readHighScore()
    };
  }

  function showToast(message, duration = 3200) {
    clearTimeout(toastTimer);
    elements.toast.textContent = message;
    elements.toast.classList.add('visible');
    toastTimer = setTimeout(() => elements.toast.classList.remove('visible'), duration);
  }

  function setCamera(active) {
    elements.scene.classList.toggle('camera-on', active);
  }

  function stopCamera() {
    cameraRequestId += 1;
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
      cameraStream = null;
    }
    elements.video.srcObject = null;
    setCamera(false);
  }

  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      elements.notice.textContent = 'الوضع اللمسي مفعّل لأن الكاميرا غير مدعومة.';
      return;
    }

    const requestId = ++cameraRequestId;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' } }
      });
      if (requestId !== cameraRequestId || state.status !== 'running') {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      cameraStream = stream;
      elements.video.srcObject = stream;
      await elements.video.play();
      if (requestId !== cameraRequestId || state.status !== 'running') {
        stream.getTracks().forEach((track) => track.stop());
        if (cameraStream === stream) {
          cameraStream = null;
          elements.video.srcObject = null;
          setCamera(false);
        }
        return;
      }
      setCamera(true);
      elements.notice.textContent = 'الكاميرا تعمل محليًا على جهازك.';
    } catch {
      if (requestId === cameraRequestId) {
        if (cameraStream) {
          cameraStream.getTracks().forEach((track) => track.stop());
          cameraStream = null;
        }
        elements.video.srcObject = null;
        setCamera(false);
        elements.notice.textContent = 'الكاميرا غير متاحة؛ انتقلنا إلى الوضع اللمسي.';
      }
    }
  }

  function ensureAudio() {
    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    if (!AudioEngine) {
      return;
    }
    if (!audioContext) {
      audioContext = new AudioEngine();
    }
    if (audioContext.state === 'suspended') {
      audioContext.resume();
    }
  }

  function playTone(frequency, duration = 0.08, type = 'sine', volume = 0.035) {
    if (!audioContext) {
      return;
    }
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const now = audioContext.currentTime;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + duration);
  }

  function vibrate(pattern) {
    if (navigator.vibrate) {
      navigator.vibrate(pattern);
    }
  }

  function updateHighScores() {
    state.highScore = Math.max(state.highScore, readHighScore());
    elements.menuHighScore.textContent = String(state.highScore);
    elements.finalHighScore.textContent = String(state.highScore);
  }

  function updateHud() {
    elements.score.textContent = String(state.score);
    elements.time.textContent = Core.formatTime(state.timeLeft);
    elements.level.textContent = String(state.level);
  }

  function updateAim() {
    elements.crosshair.style.transform = `translate(${state.aim.x}px, ${state.aim.y}px) translate(-50%, -50%)`;
  }

  function setAimFromEvent(event) {
    const rect = elements.scene.getBoundingClientRect();
    state.aim.x = Core.clamp(event.clientX - rect.left, 0, rect.width);
    state.aim.y = Core.clamp(event.clientY - rect.top, 0, rect.height);
    updateAim();
  }

  function centerAim() {
    const rect = elements.scene.getBoundingClientRect();
    state.aim.x = rect.width / 2;
    state.aim.y = rect.height * 0.42;
    updateAim();
  }

  function positionTarget(target) {
    const element = elements.targets.querySelector(`[data-target-id="${target.id}"]`);
    if (!element) {
      return;
    }
    element.style.width = `${target.radius * 2}px`;
    element.style.height = `${target.radius * 2}px`;
    element.style.transform = `translate(${target.x}px, ${target.y}px) translate(-50%, -50%)`;
  }

  function removeTarget(target) {
    const element = elements.targets.querySelector(`[data-target-id="${target.id}"]`);
    if (element) {
      element.remove();
    }
  }

  function clearTargets() {
    elements.targets.replaceChildren();
    elements.effects.replaceChildren();
    state.targets = [];
  }

  function spawnTarget() {
    const rect = elements.scene.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) {
      return;
    }
    const type = Core.chooseTargetType(state.level);
    const target = Core.createTarget(state.nextTargetId++, rect.width, rect.height, type);
    const element = document.createElement('div');
    element.className = `target target-${target.type}`;
    element.dataset.targetId = String(target.id);
    elements.targets.appendChild(element);
    state.targets.push(target);
    positionTarget(target);
  }

  function updateTargets(dt) {
    const rect = elements.scene.getBoundingClientRect();
    const survivors = [];
    for (const target of state.targets) {
      const moved = Core.moveTarget(target, dt, rect.width, rect.height);
      if (moved.life <= 0) {
        removeTarget(moved);
        state.combo = 0;
        continue;
      }
      Object.assign(target, moved);
      positionTarget(target);
      survivors.push(target);
    }
    state.targets = survivors;
  }

  function createBeam(aim) {
    const sceneRect = elements.scene.getBoundingClientRect();
    const blasterRect = elements.blaster.getBoundingClientRect();
    const startX = blasterRect.left - sceneRect.left + blasterRect.width / 2;
    const startY = blasterRect.top - sceneRect.top + 8;
    const dx = aim.x - startX;
    const dy = aim.y - startY;
    const length = Math.max(1, Math.hypot(dx, dy));
    const angle = Math.atan2(dy, dx) * (180 / Math.PI);
    const beam = document.createElement('div');
    beam.className = 'beam';
    beam.style.left = `${startX}px`;
    beam.style.top = `${startY}px`;
    beam.style.width = `${length}px`;
    beam.style.transform = `rotate(${angle}deg)`;
    elements.effects.appendChild(beam);
    setTimeout(() => beam.remove(), 220);
  }

  function createExplosion(target) {
    const explosion = document.createElement('div');
    explosion.className = `explosion ${target.type}`;
    explosion.style.left = `${target.x}px`;
    explosion.style.top = `${target.y}px`;
    elements.effects.appendChild(explosion);
    setTimeout(() => explosion.remove(), 500);
  }

  function fire() {
    if (state.status !== 'running') {
      return;
    }
    ensureAudio();
    state.shots += 1;
    createBeam(state.aim);
    playTone(240, 0.07, 'sawtooth', 0.025);

    let closest = null;
    let closestDistance = Infinity;
    for (const target of state.targets) {
      if (!Core.isHit(target, state.aim.x, state.aim.y, 16)) {
        continue;
      }
      const distance = Math.hypot(target.x - state.aim.x, target.y - state.aim.y);
      if (distance < closestDistance) {
        closest = target;
        closestDistance = distance;
      }
    }

    if (!closest) {
      state.combo = 0;
      playTone(90, 0.05, 'square', 0.015);
      updateHud();
      return;
    }

    state.hits += 1;
    const destroyed = closest.hp <= 1;
    state.score += Core.calculateHitScore(closest.baseScore, state.combo, destroyed);
    closest.hp -= 1;

    if (destroyed) {
      state.combo += 1;
      state.targets = state.targets.filter((target) => target.id !== closest.id);
      removeTarget(closest);
      createExplosion(closest);
      playTone(620, 0.12, 'triangle', 0.04);
      vibrate(12);
    } else {
      const element = elements.targets.querySelector(`[data-target-id="${closest.id}"]`);
      if (element) {
        element.classList.add('target-hit');
        setTimeout(() => element.classList.remove('target-hit'), 120);
      }
      playTone(360, 0.08, 'square', 0.025);
      vibrate(6);
    }

    state.level = Core.getLevel(state.score);
    updateHud();
  }

  function startGame() {
    stopCamera();
    clearTargets();
    state = { ...createState(), status: 'running', lastFrame: performance.now() };
    elements.menu.hidden = true;
    elements.pauseScreen.hidden = true;
    elements.gameOver.hidden = true;
    elements.hud.hidden = false;
    elements.pauseButton.hidden = false;
    elements.fireButton.disabled = false;
    elements.notice.textContent = '';
    updateHighScores();
    updateHud();
    centerAim();
    ensureAudio();
    playTone(440, 0.1, 'triangle', 0.03);
    if (elements.cameraToggle.checked) {
      startCamera();
    } else {
      elements.notice.textContent = 'الوضع اللمسي مفعّل.';
    }
  }

  function pauseGame() {
    if (state.status !== 'running') {
      return;
    }
    state.status = 'paused';
    stopCamera();
    elements.pauseScreen.hidden = false;
    elements.fireButton.disabled = true;
  }

  function resumeGame() {
    if (state.status !== 'paused') {
      return;
    }
    state.status = 'running';
    state.lastFrame = performance.now();
    elements.pauseScreen.hidden = true;
    elements.fireButton.disabled = false;
    ensureAudio();
    if (elements.cameraToggle.checked) {
      startCamera();
    }
  }

  function endGame() {
    state.status = 'over';
    stopCamera();
    state.highScore = Math.max(state.highScore, state.score);
    saveHighScore(state.highScore);
    elements.finalScore.textContent = String(state.score);
    elements.finalAccuracy.textContent = `${Core.getAccuracy(state.hits, state.shots)}%`;
    updateHighScores();
    elements.gameOver.hidden = false;
    elements.pauseButton.hidden = true;
    elements.fireButton.disabled = true;
    playTone(330, 0.18, 'triangle', 0.035);
  }

  function goHome() {
    state.status = 'idle';
    stopCamera();
    clearTargets();
    elements.menu.hidden = false;
    elements.pauseScreen.hidden = true;
    elements.gameOver.hidden = true;
    elements.hud.hidden = true;
    elements.pauseButton.hidden = true;
    elements.fireButton.disabled = true;
    elements.notice.textContent = '';
    updateHighScores();
  }

  function frame(now) {
    const dt = state.lastFrame ? Math.min((now - state.lastFrame) / 1000, 0.05) : 0;
    state.lastFrame = now;

    if (state.status === 'running') {
      state.timeLeft -= dt;
      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        updateHud();
        endGame();
      } else {
        state.spawnIn += dt * 1000;
        const interval = Core.getSpawnInterval(state.level);
        while (state.spawnIn >= interval) {
          state.spawnIn -= interval;
          spawnTarget();
        }
        updateTargets(dt);
        updateHud();
      }
    }

    requestAnimationFrame(frame);
  }

  elements.startButton.addEventListener('click', startGame);
  elements.restartButton.addEventListener('click', startGame);
  elements.homeButton.addEventListener('click', goHome);
  elements.quitButton.addEventListener('click', goHome);
  elements.pauseButton.addEventListener('click', pauseGame);
  elements.resumeButton.addEventListener('click', resumeGame);
  elements.fireButton.addEventListener('click', fire);
  elements.scene.addEventListener('pointerdown', (event) => {
    setAimFromEvent(event);
    fire();
  });
  elements.scene.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse' || event.buttons > 0) {
      setAimFromEvent(event);
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.status === 'running') {
      pauseGame();
    }
  });
  window.addEventListener('resize', () => {
    const rect = elements.scene.getBoundingClientRect();
    state.aim.x = Core.clamp(state.aim.x, 0, rect.width);
    state.aim.y = Core.clamp(state.aim.y, 0, rect.height);
    updateAim();
    state.targets.forEach((target) => {
      const moved = Core.moveTarget(target, 0, rect.width, rect.height);
      Object.assign(target, moved);
      positionTarget(target);
    });
  });
  window.addEventListener('beforeunload', stopCamera);

  updateHighScores();
  updateHud();
  requestAnimationFrame(() => {
    centerAim();
    requestAnimationFrame(frame);
  });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js'));
  }
})();
