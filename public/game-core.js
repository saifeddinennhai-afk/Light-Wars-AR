(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.NovaCore = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const ROUND_SECONDS = 60;
  const TARGET_TYPES = {
    drone: { baseScore: 100, hp: 1, radius: 0.075, speed: 70 },
    shield: { baseScore: 180, hp: 2, radius: 0.09, speed: 45 },
    bonus: { baseScore: 250, hp: 1, radius: 0.06, speed: 95 }
  };

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function formatTime(value) {
    const seconds = Math.max(0, Math.ceil(Number.isFinite(value) ? value : 0));
    const minutes = Math.floor(seconds / 60);
    const remaining = seconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`;
  }

  function getLevel(score) {
    return Math.max(1, Math.floor(Math.max(0, score) / 500) + 1);
  }

  function getAccuracy(hits, shots) {
    if (shots <= 0) {
      return 0;
    }
    return Math.round((hits / shots) * 100);
  }

  function getMultiplier(combo) {
    return 1 + Math.min(4, Math.floor(Math.max(0, combo) / 3));
  }

  function calculateHitScore(baseScore, combo, destroyed = true) {
    const base = destroyed ? Math.max(0, baseScore) : 25;
    return base * getMultiplier(combo);
  }

  function isHit(target, x, y, padding = 12) {
    const dx = target.x - x;
    const dy = target.y - y;
    const radius = Math.max(0, target.radius) + Math.max(0, padding);
    return dx * dx + dy * dy <= radius * radius;
  }

  function moveTarget(target, dt, width, height) {
    const step = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
    let x = target.x + target.vx * step;
    let y = target.y + target.vy * step;
    let vx = target.vx;
    let vy = target.vy;
    const radius = Math.max(0, target.radius);
    const minX = Math.min(radius, width / 2);
    const maxX = Math.max(width / 2, width - radius);
    const minY = Math.min(radius, height / 2);
    const maxY = Math.max(height / 2, height - radius);

    if (x < minX) {
      x = minX;
      vx = Math.abs(vx);
    } else if (x > maxX) {
      x = maxX;
      vx = -Math.abs(vx);
    }

    if (y < minY) {
      y = minY;
      vy = Math.abs(vy);
    } else if (y > maxY) {
      y = maxY;
      vy = -Math.abs(vy);
    }

    return { ...target, x, y, vx, vy, life: target.life - step };
  }

  function createTarget(id, width, height, typeName, random = Math.random) {
    const type = TARGET_TYPES[typeName] || TARGET_TYPES.drone;
    const radius = clamp(Math.min(width, height) * type.radius, 22, 48);
    const marginX = Math.min(radius + 8, width / 2);
    const marginY = Math.min(radius + 8, height / 2);
    const x = marginX + random() * Math.max(0, width - marginX * 2);
    const upperHeight = Math.max(0, height * 0.68 - marginY * 2);
    const y = marginY + random() * upperHeight;
    const angle = random() * Math.PI * 2;
    const speed = type.speed * (0.75 + random() * 0.5);

    return {
      id,
      type: TARGET_TYPES[typeName] ? typeName : 'drone',
      x: clamp(x, 0, width),
      y: clamp(y, 0, height),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius,
      hp: type.hp,
      life: 5.5,
      baseScore: type.baseScore
    };
  }

  function chooseTargetType(level, random = Math.random) {
    const value = random();
    if (level >= 2 && value < 0.18) {
      return 'bonus';
    }
    if (level >= 3 && value < 0.38) {
      return 'shield';
    }
    return 'drone';
  }

  function getSpawnInterval(level) {
    return Math.max(320, 900 - (Math.max(1, level) - 1) * 70);
  }

  return {
    ROUND_SECONDS,
    TARGET_TYPES,
    clamp,
    formatTime,
    getLevel,
    getAccuracy,
    getMultiplier,
    calculateHitScore,
    isHit,
    moveTarget,
    createTarget,
    chooseTargetType,
    getSpawnInterval
  };
});
