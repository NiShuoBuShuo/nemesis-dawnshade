const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { layout } = require('../dist/windowLayout')
const { wardrobe, scanOutfits, selection } = require('../dist/wardrobe')
const manifest = require('../assets/assets_manifest.json')
const { walkFrame, placement, dressedFrame } =
  require('node:vm').runInNewContext(
    fs.readFileSync('dist/costume.js', 'utf8') +
      '\n;({walkFrame,placement,dressedFrame})',
  )
const area = { x: 0, y: 25, width: 1500, height: 900 }
test('重复显示事件不读取或修改窗口，冷启动位于工作区右下', () => {
  assert.equal(
    layout(area, { ...area }, () => assert.fail('unchanged')),
    undefined,
  )
  assert.deepEqual(
    layout(undefined, area, () => ({ ...area })),
    { x: 820, y: 465, width: 680, height: 460 },
  )
})
test('工作区变化保留可见窗口，只夹紧越界轴并适配小屏', () => {
  const read = () => ({ x: 590, y: 350, width: 680, height: 460 })
  assert.equal(layout(area, { ...area, y: 30 }, read), null)
  assert.deepEqual(layout(area, { ...area, height: 760 }, read), {
    ...read(),
    y: 325,
  })
  assert.deepEqual(layout(area, { ...area, x: -1400, width: 1400 }, read), {
    ...read(),
    x: -680,
  })
  const small = { x: -300, y: -70, width: 300, height: 400 }
  assert.deepEqual(layout(area, small, read), small)
})
test('真实 4 帧步态按 6.5 FPS 循环，支持默认和自定义帧率', () => {
  const walk = manifest.states.walk
  assert.equal(walk.frames.length, 4)
  assert.equal(walk.speed_px_per_sec, 78)
  for (let i = 0; i < 12; i++) {
    const name = 'sprites/walk_0' + ((i % 4) + 1) + '.png'
    assert.equal(walkFrame(walk, Math.ceil((1000 * i) / 6.5)), name)
    assert.equal(
      walkFrame({ frames: walk.frames }, Math.ceil((1000 * i) / 6.5)),
      name,
    )
    assert.equal(walkFrame({ ...walk, fps: 5 }, i * 200), name)
  }
})
test('皇冠和猫耳随尺寸计算中心及角度，缓降时隐藏', () => {
  const [none, crown, ears] = wardrobe.accessories
  assert.equal(placement(none, 'idle', 220), undefined)
  for (const item of [crown, ears]) {
    assert.equal(placement(item, 'fall_glide', 220), undefined)
    const data = fs.readFileSync('assets/' + item.file)
    assert.equal(data.readUInt32BE(16), 256)
    assert.equal(data.readUInt32BE(20), 256)
    assert.equal(data[25], 6)
  }
  const c = placement(crown, 'walk', 300)
  assert.ok(Math.abs(c.x - 169.5) < 1e-6)
  assert.equal(c.y, 49.5)
  assert.ok(Math.abs(c.side - 102) < 1e-6)
  assert.equal(c.angle, (4 * Math.PI) / 180)
  assert.equal(placement(ears, 'idle', 160).side, 59.2)
})
test('过滤空目录、非清单文件和无效贴图，支持部分时装、缺帧与卸载回退', (t) => {
  const dir = fs.mkdtempSync(
    path.join(require('node:os').tmpdir(), 'wardrobe-'),
  )
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const folder = path.join(dir, 'cozy_night/sprites')
  fs.mkdirSync(folder, { recursive: true })
  const scan = () =>
    scanOutfits([dir], manifest, (p) => fs.readFileSync(p).length > 10)
  assert.equal(scan().length, 1)
  fs.writeFileSync(path.join(folder, 'idle_open.png'), '')
  fs.copyFileSync('assets/sprites/walk.png', path.join(folder, 'unknown.png'))
  assert.equal(scan().length, 1)
  fs.copyFileSync(
    'assets/sprites/idle_open.png',
    path.join(folder, 'idle_open.png'),
  )
  const list = scan()
  assert.equal(list.length, 2)
  const frames = list[1].frames
  assert.match(
    dressedFrame('sprites/idle_open.png', frames, () => true),
    /^file:/,
  )
  assert.equal(
    dressedFrame('sprites/idle_open.png', frames, () => false),
    'sprites/idle_open.png',
  )
  assert.equal(
    dressedFrame('sprites/walk_02.png', frames, () => true),
    'sprites/walk_02.png',
  )
  const saved = { outfit: 'cozy_night', accessory: 'thorn_crown' }
  assert.deepEqual(selection(list, saved), saved)
  fs.unlinkSync(path.join(folder, 'idle_open.png'))
  assert.deepEqual(selection(scan(), saved), {
    outfit: 'dawnshade_default',
    accessory: 'thorn_crown',
  })
  assert.deepEqual(selection(scan(), {}), {
    outfit: 'dawnshade_default',
    accessory: 'none',
  })
})
