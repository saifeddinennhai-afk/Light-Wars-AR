const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../public/game-core.js');

test('formatTime rounds and clamps the round clock', () => {
  assert.equal(Core.formatTime(60), '01:00');
  assert.equal(Core.formatTime(59), '00:59');
  assert.equal(Core.formatTime(59.2), '01:00');
  assert.equal(Core.formatTime(-4), '00:00');
});

test('getLevel increases every 500 points', () => {
  assert.equal(Core.getLevel(0), 1);
  assert.equal(Core.getLevel(499), 1);
  assert.equal(Core.getLevel(500), 2);
  assert.equal(Core.getLevel(1200), 3);
});

test('getAccuracy handles empty and partial rounds', () => {
  assert.equal(Core.getAccuracy(0, 0), 0);
  assert.equal(Core.getAccuracy(3, 4), 75);
  assert.equal(Core.getAccuracy(1, 3), 33);
});

test('combo multiplier is capped at five', () => {
  assert.equal(Core.getMultiplier(0), 1);
  assert.equal(Core.getMultiplier(2), 1);
  assert.equal(Core.getMultiplier(3), 2);
  assert.equal(Core.getMultiplier(12), 5);
  assert.equal(Core.getMultiplier(30), 5);
});

test('calculateHitScore rewards destroyed targets and combos', () => {
  assert.equal(Core.calculateHitScore(100, 0), 100);
  assert.equal(Core.calculateHitScore(100, 3), 200);
  assert.equal(Core.calculateHitScore(100, 3, false), 50);
});

test('isHit uses target radius and aiming padding', () => {
  const target = { x: 50, y: 50, radius: 20 };
  assert.equal(Core.isHit(target, 50, 50), true);
  assert.equal(Core.isHit(target, 75, 50, 5), true);
  assert.equal(Core.isHit(target, 90, 50, 5), false);
});

test('moveTarget bounces at screen edges and decreases life', () => {
  const target = { x: 10, y: 50, vx: -20, vy: 0, radius: 10, life: 2 };
  const moved = Core.moveTarget(target, 0.1, 100, 100);
  assert.equal(moved.x, 10);
  assert.equal(moved.vx, 20);
  assert.ok(Math.abs(moved.life - 1.9) < 0.0001);
});

test('createTarget keeps deterministic targets inside the scene', () => {
  const target = Core.createTarget(7, 320, 480, 'shield', () => 0.5);
  assert.equal(target.id, 7);
  assert.equal(target.type, 'shield');
  assert.equal(target.hp, 2);
  assert.ok(target.x >= 0 && target.x <= 320);
  assert.ok(target.y >= 0 && target.y <= 480);
  assert.ok(target.radius >= 22 && target.radius <= 48);
});

test('chooseTargetType unlocks bonus and shield targets', () => {
  assert.equal(Core.chooseTargetType(1, () => 0.1), 'drone');
  assert.equal(Core.chooseTargetType(2, () => 0.1), 'bonus');
  assert.equal(Core.chooseTargetType(3, () => 0.25), 'shield');
  assert.equal(Core.chooseTargetType(3, () => 0.8), 'drone');
});

test('getSpawnInterval gets faster and never below the minimum', () => {
  assert.equal(Core.getSpawnInterval(1), 900);
  assert.equal(Core.getSpawnInterval(2), 830);
  assert.equal(Core.getSpawnInterval(100), 320);
});
