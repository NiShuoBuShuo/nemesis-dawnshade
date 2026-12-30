const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const manifest = require('../assets/assets_manifest.json')
test('14 种状态和 20 张 PNG 素材', () => {
  const states = Object.values(manifest.states)
  assert.equal(states.length, 14)
  const paths = [
    ...states.flatMap((s) => s.frames),
    manifest.ui.app_icon,
    manifest.vfx.thorns_ring.file,
  ]
  assert.equal(new Set(paths).size, 20)
  for (const file of paths) {
    const data = readFileSync('assets/' + file)
    assert.equal(data.toString('hex', 0, 8), '89504e470d0a1a0a', file)
    assert.equal(data.readUInt32BE(16), 512, file)
    assert.equal(data.readUInt32BE(20), 512, file)
    assert.equal(data[25], 6, file)
  }
})
test('气泡台词完整', () => {
  for (const k of [
    'greeting_morning',
    'greeting_afternoon',
    'greeting_night',
    'pet_happy',
    'drag_start',
    'fall_glide',
    'skill_canopy',
    'sleep',
    'focus_start',
    'focus_break',
  ]) {
    const lines = manifest.dialogues[k]
    assert.ok(lines.length && lines.every((line) => line.trim()), k)
  }
})
