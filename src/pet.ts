const canvas = document.querySelector('canvas')!
const ctx = canvas.getContext('2d')!
const bubble = document.getElementById('bubble')!
const api = window.pet
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(v, b))
const random = (a: number, b: number) => a + Math.random() * (b - a)
const wave = (t: number, ms: number) => Math.sin((t * 2 * Math.PI) / ms)
const pick = (lines: string[]) =>
  lines[Math.floor(Math.random() * lines.length)]
const images = new Map<string, HTMLImageElement>()
const masks = new Map<string, Uint8ClampedArray>()
async function load(file: string) {
  const img = new Image()
  img.src = '../assets/' + file
  await img.decode()
  images.set(file, img)
  const layer = document.createElement('canvas')
  layer.width = layer.height = 512
  const g = layer.getContext('2d')!
  g.drawImage(img, 0, 0)
  masks.set(file, g.getImageData(0, 0, 512, 512).data)
}
let config: Manifest, area: Area, opt: Settings
let pose: Pose = 'idle',
  started = 0,
  until = 0,
  lastInteraction = 0,
  nextAI = 0,
  blink = 0
let x = 0,
  y = 0,
  originX = NaN,
  originY = NaN,
  dir = 1,
  fallX = 0,
  vy = 0,
  tilt = 0,
  target = 0,
  landed = -1000
let focusing = false,
  rest = false,
  pendingBreak = false,
  shownUntil = 0
let cursor = { x: -1, y: -1 },
  hit = false,
  strokes = 0,
  previousStroke = 0,
  previousDX = 0
let press:
  | { x: number; y: number; dx: number; dy: number; time: number }
  | undefined
let waking = false,
  clickTimer = 0,
  lastClick = -1000
const particles: { t: number; dx: number; dy: number; kind: string }[] = []
const ground = () =>
  area.y + area.height - opt.size * (1 - config.canvas.anchor.y)
const left = () => area.x + opt.size / 2
const right = () => area.x + area.width - opt.size / 2
function limit() {
  x = clamp(x, left(), right())
  y = clamp(y, area.y + opt.size * config.canvas.anchor.y + 5, ground())
}
function schedule(t: number) {
  nextAI = t + random(12000, 25000)
}
function interact() {
  lastInteraction = performance.now()
  schedule(lastInteraction)
}
function say(key: Dialogue, ms = 3600) {
  bubble.querySelector('span')!.textContent = pick(config.dialogues[key])
  shownUntil = performance.now() + ms
}
function greet() {
  const hour = new Date().getHours()
  say(
    hour >= 5 && hour < 12
      ? 'greeting_morning'
      : hour >= 12 && hour < 18
        ? 'greeting_afternoon'
        : 'greeting_night',
    5000,
  )
}
function change(next: Pose, ms = 0) {
  const t = performance.now()
  pose = next
  document.body.dataset.pose = pose
  started = t
  until = ms ? t + ms : 0
  if (next === 'idle') {
    blink =
      t + random(...(config.states.idle.blink_interval_ms as [number, number]))
    schedule(t)
    if (focusing && !press) {
      x = right() - 10
      y = ground()
    }
  }
  if (next === 'happy' || next === 'skill_canopy') {
    const n = next === 'happy' ? Math.floor(random(6, 11)) : 16
    const types = config.states[next].particles
    for (let i = 0; i < n; i++)
      particles.push({
        t: t + random(0, 400),
        dx: random(-0.48, 0.48),
        dy: random(0.45, 0.88),
        kind: types[i % types.length],
      })
  }
}
function happy() {
  if (pose === 'fall_glide') y = ground()
  interact()
  change('happy', config.states.happy.duration_ms)
  say('pet_happy', 2600)
}
function skill() {
  if (pose === 'fall_glide') y = ground()
  interact()
  change('skill_canopy', config.states.skill_canopy.duration_ms)
  say('skill_canopy')
}
function release() {
  press = undefined
  if (ground() - y > 40) {
    vy = 0
    fallX = x
    change('fall_glide')
    say('fall_glide', 2200)
  } else {
    y = ground()
    change('idle')
  }
}
function pointer(px: number, py: number) {
  const t = performance.now(),
    dx = px - cursor.x
  cursor = { x: px, y: py }
  if (press) {
    if (pose !== 'drag' && Math.hypot(px - press.x, py - press.y) > 4) {
      clearTimeout(clickTimer)
      tilt = target = 0
      change('drag')
      say('drag_start')
    }
    if (pose === 'drag') {
      const m = config.states.drag.motion
      target = clamp(
        ((dx * 16.67) / Math.max(5, t - press.time)) * m.velocity_to_angle,
        -m.max_angle_deg,
        m.max_angle_deg,
      )
      press.time = t
      x = px - press.dx
      y = py - press.dy
      limit()
    }
  } else if (
    !opt.pass &&
    hit &&
    (pose === 'idle' || pose === 'happy' || pose === 'walk') &&
    Math.abs(px - x) < opt.size * 0.24 &&
    py < y - opt.size * 0.49 &&
    py > y - opt.size * 0.84 &&
    Math.abs(dx) > 2
  ) {
    if (t - previousStroke > 360) strokes = 0
    else if (dx * previousDX < 0) strokes++
    previousDX = dx
    previousStroke = t
    if (strokes >= 2) {
      strokes = 0
      happy()
    }
  }
}
window.onpointerdown = (e) => {
  if (!hit || opt.pass) return
  interact()
  waking = pose === 'sleep'
  if (waking) {
    change('idle')
    shownUntil = 0
  }
  if (e.button !== 0) return
  canvas.setPointerCapture(e.pointerId)
  cursor = { x: e.screenX, y: e.screenY }
  press = {
    ...cursor,
    dx: cursor.x - x,
    dy: cursor.y - y,
    time: performance.now(),
  }
}
window.onpointermove = (e) => {
  if (press) pointer(e.screenX, e.screenY)
}
window.onpointercancel = () => {
  if (press) release()
}
window.onpointerup = (e) => {
  if (!press || e.button !== 0) return
  interact()
  if (pose === 'drag') {
    release()
    return
  }
  press = undefined
  if (waking) return
  const t = performance.now()
  if (t - lastClick < 320) {
    clearTimeout(clickTimer)
    lastClick = -1000
    skill()
  } else {
    lastClick = t
    clickTimer = window.setTimeout(() => {
      if (!press) happy()
    }, 320)
  }
}
window.oncontextmenu = (e) => {
  e.preventDefault()
  if (hit && !opt.pass) api.menu()
}
function advance(t: number, dt: number) {
  const s = config.states
  if (press) {
    if (pose !== 'drag' && t - press.time > 250) {
      change('drag')
      say('drag_start')
      tilt = target = 0
    }
    if (t - press.time > 55) target = 0
    tilt += (target - tilt) * (1 - s.drag.motion.damping ** (dt * 60))
    return
  }
  if (pose === 'fall_glide') {
    const m = s.fall_glide.motion
    vy = Math.min(m.terminal_velocity_y, vy + m.gravity_px_per_sec2 * dt)
    y += vy * dt
    x =
      fallX +
      m.horizontal_sway_amp_px * wave(t - started, m.horizontal_sway_period_ms)
    if (y >= ground()) {
      y = ground()
      landed = t
      change('idle')
    }
    limit()
    return
  }
  if (pendingBreak) {
    pendingBreak = false
    interact()
    change('alert_focus', s.alert_focus.duration_ms)
    say('focus_break', 5000)
  }
  if (until && t >= until) change('idle')
  if (focusing || rest) return
  if (
    (pose === 'idle' || pose === 'walk') &&
    t - lastInteraction >= s.sleep.idle_timeout_sec * 1000
  ) {
    change('sleep')
    say('sleep')
  }
  if (pose === 'walk') {
    x += dir * dt * s.walk.speed_px_per_sec
    if (x <= left() || x >= right()) {
      dir *= -1
      limit()
    }
  } else if (pose === 'idle' && t >= nextAI) {
    schedule(t)
    const r = Math.random()
    if (r >= 0.9) greet()
    else if (r >= 0.6 && opt.roam) {
      dir = Math.random() < 0.5 ? -1 : 1
      change('walk', random(2500, 6300))
    }
  }
}
function effects(t: number, cx: number, cy: number, size: number) {
  ctx.save()
  ctx.textAlign = 'center'
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i],
      u = (t - p.t) / 1550
    if (u > 1) {
      particles.splice(i, 1)
      continue
    }
    if (u < 0) continue
    ctx.save()
    ctx.translate(
      cx + size * p.dx * (0.65 + u) + 10 * wave(u, 1),
      cy - size * (p.dy - 0.36 * u * u),
    )
    ctx.rotate(p.dx * 8 + u * 4)
    ctx.globalAlpha = Math.sin(Math.PI * u)
    ctx.shadowBlur = 7
    ctx.shadowColor = '#af72ff'
    if (p.kind === 'white_petal') {
      ctx.fillStyle = 'white'
      ctx.beginPath()
      ctx.ellipse(0, 0, 2.5, 5, 0, 0, 7)
      ctx.fill()
    } else {
      ctx.fillStyle = '#debcff'
      ctx.font = '18px serif'
      ctx.fillText(p.kind === 'amethyst_shard' ? '♦' : '✦', 0, 0)
    }
    ctx.restore()
  }
  if (pose === 'sleep')
    for (let i = 0; i < 4; i++) {
      const u = ((t - started) / 3400 + i / 4) % 1
      ctx.globalAlpha = Math.sin(Math.PI * u)
      ctx.fillStyle = '#e5d6ff'
      ctx.font = 'bold ' + (12 + u * 10) + 'px serif'
      ctx.shadowBlur = 4
      ctx.shadowColor = '#612b99'
      ctx.fillText(
        i === 0 ? '☾' : 'z',
        cx + size * (0.23 + 0.18 * u),
        cy - size * (0.61 + 0.39 * u),
      )
    }
  ctx.restore()
}
// Reuse the last painted transform for pointer events between animation frames.
let inverse: DOMMatrix, currentFile: string
function updateHit() {
  if (!inverse) return
  const d = devicePixelRatio,
    size = opt.size,
    file = currentFile
  const point = inverse.transformPoint({
    x: (cursor.x - originX) * d,
    y: (cursor.y - originY) * d,
  })
  const u = Math.floor((point.x * 512) / size),
    v = Math.floor((point.y * 512) / size)
  const active =
    !!press ||
    (!opt.pass &&
      u >= 0 &&
      u < 512 &&
      v >= 0 &&
      v < 512 &&
      masks.get(file)![(v * 512 + u) * 4 + 3] > 0)
  if (active !== hit) {
    hit = active
    api.hit(hit)
  }
}
function draw(t: number) {
  const size = opt.size,
    s = config.states,
    a = t - started
  const ox = Math.round(
    clamp(x - innerWidth / 2, area.x, area.x + area.width - innerWidth),
  )
  const oy = Math.round(
    clamp(y - size - 132, area.y, area.y + area.height - innerHeight),
  )
  if (ox !== originX || oy !== originY) {
    api.move(ox, oy)
    originX = ox
    originY = oy
  }
  const cx = x - ox,
    cy = y - oy,
    d = devicePixelRatio
  if (
    canvas.width !== Math.round(innerWidth * d) ||
    canvas.height !== Math.round(innerHeight * d)
  ) {
    canvas.width = Math.round(innerWidth * d)
    canvas.height = Math.round(innerHeight * d)
  }
  ctx.setTransform(d, 0, 0, d, 0, 0)
  ctx.clearRect(0, 0, innerWidth, innerHeight)
  let file = s[pose].frames[0],
    lift = 0,
    angle = 0,
    sx = 1,
    sy = 1
  switch (pose) {
    case 'idle': {
      const m = s.idle.motion,
        w = wave(a, m.period_ms)
      if (t >= blink + s.idle.blink_duration_ms)
        blink = t + random(...(s.idle.blink_interval_ms as [number, number]))
      if (t >= blink) file = s.idle.frames[1]
      lift = m.amplitude_y_px * w
      sy +=
        w * m.scale_y_amp -
        0.08 * Math.sin(Math.PI * clamp((t - landed) / 280, 0, 1))
      break
    }
    case 'walk': {
      const m = s.walk.motion,
        w = wave(a, m.period_ms)
      sx = dir
      angle = m.tilt_deg * w
      lift = m.amplitude_y_px * Math.abs(w)
      break
    }
    case 'drag':
      angle = tilt
      break
    case 'fall_glide': {
      const m = s.fall_glide.motion
      angle = m.sway_tilt_deg * wave(a, m.horizontal_sway_period_ms)
      break
    }
    case 'happy': {
      const m = s.happy.motion
      lift =
        m.hop_height_px *
        Math.abs(wave(a, m.period_ms * 2)) *
        Math.exp(-a / 1200)
      break
    }
    case 'skill_canopy': {
      const m = s.skill_canopy.motion
      lift =
        (m.lift_y_px + m.amplitude_y_px * wave(a, m.period_ms)) *
        clamp(Math.min(a, until - t) / 300, 0, 1)
      break
    }
    case 'sleep':
      sy += s.sleep.motion.scale_y_amp * wave(a, s.sleep.motion.period_ms)
      break
    case 'alert_focus':
      lift =
        s.alert_focus.motion.amplitude_y_px *
        wave(a, s.alert_focus.motion.period_ms)
      angle = 1.8 * wave(a, 2400)
  }
  if (pose === 'skill_canopy' || focusing) {
    const r = config.vfx.thorns_ring
    const width =
      size *
      (r.pulse_scale_min +
        (r.pulse_scale_max - r.pulse_scale_min) *
          (0.5 + 0.5 * wave(t, r.pulse_period_ms)))
    ctx.save()
    ctx.globalAlpha = Math.max(
      focusing ? 0.25 : 0,
      pose === 'skill_canopy' ? clamp(Math.min(a, until - t) / 400, 0, 1) : 0,
    )
    ctx.translate(cx, cy - size * 0.49 - lift)
    ctx.rotate((t * r.rotate_deg_per_sec * Math.PI) / 180000)
    ctx.drawImage(images.get(r.file)!, -width / 2, -width / 2, width, width)
    ctx.restore()
  }
  ctx.save()
  ctx.translate(cx, cy - size * 0.465 - lift)
  ctx.rotate((angle * Math.PI) / 180)
  ctx.scale(sx, sy)
  ctx.translate(-size / 2, -size / 2)
  ctx.drawImage(images.get(file)!, 0, 0, size, size)
  inverse = ctx.getTransform().inverse()
  currentFile = file
  updateHit()
  ctx.restore()
  effects(t, cx, cy, size)
  bubble.classList.toggle('visible', t < shownUntil)
  if (t < shownUntil) {
    const w = bubble.offsetWidth,
      h = bubble.offsetHeight
    let bx = cx - w / 2,
      by = cy - size - lift - h - 4
    if (by < 8) {
      bx = cx < innerWidth / 2 ? cx + size * 0.42 : cx - size * 0.42 - w
      by = cy - size * 0.78
    }
    bubble.style.left = clamp(bx, 8, innerWidth - w - 8) + 'px'
    bubble.style.top = clamp(by, 8, innerHeight - h - 8) + 'px'
  }
}
let last = 0
function frame(t: number) {
  if (
    !document.hidden &&
    t - last >= ((pose === 'idle' || pose === 'sleep') && !press ? 30 : 14)
  ) {
    advance(t, Math.min(0.08, (t - last) / 1000))
    draw(t)
    last = t
  }
  requestAnimationFrame(frame)
}
api.listen(async (e) => {
  if (e.kind === 'init') {
    config = e.config
    area = e.area
    opt = e.options
    const theme = config.theme
    for (const [name, value] of Object.entries({
      bg: theme.bubble_bg,
      border: theme.bubble_border,
      text: theme.text_primary,
      gold: theme.accent_gold,
    }))
      bubble.style.setProperty('--' + name, value)
    await Promise.all(
      [
        ...Object.values(config.states).flatMap((s) => s.frames),
        config.vfx.thorns_ring.file,
      ].map(load),
    )
    x = right() - 36
    y = ground()
    interact()
    change('idle')
    greet()
    draw(performance.now())
    api.ready()
    requestAnimationFrame(frame)
  } else if (!config) return
  else if (e.kind === 'cursor') {
    if (!press) {
      pointer(e.x, e.y)
      updateHit()
    }
  } else if (e.kind === 'settings' || e.kind === 'area') {
    if (e.kind === 'area') {
      area = e.area
      originX = NaN
    } else opt = e.options
    if (press || pose === 'fall_glide' || (pose === 'walk' && !opt.roam)) {
      press = undefined
      change('idle')
    }
    y = ground()
    limit()
  } else {
    interact()
    if (e.name === 'break') {
      focusing = false
      rest = true
      pendingBreak = true
      return
    }
    if (e.name === 'wake') {
      if (pose === 'sleep') change('idle')
      return
    }
    if (e.name === 'stop') {
      focusing = rest = pendingBreak = false
      shownUntil = 0
      return
    }
    press = undefined
    clearTimeout(clickTimer)
    y = ground()
    if (e.name === 'focus') {
      focusing = true
      rest = false
      x = right() - 10
    }
    skill()
    if (e.name === 'focus') say('focus_start', 4200)
  }
})
