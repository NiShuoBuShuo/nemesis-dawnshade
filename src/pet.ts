const canvas = document.querySelector('canvas')!
const ctx = canvas.getContext('2d')!
const bubble = document.getElementById('bubble')!
const api = window.pet
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(v, b))
const random = (a: number, b: number) => a + Math.random() * (b - a)
const wave = (t: number, ms: number) => Math.sin((t * 2 * Math.PI) / ms)
const pick = (lines: string[]) =>
  lines[Math.floor(Math.random() * lines.length)]
const MASK_SIZE = 128
const images = new Map<string, HTMLImageElement>()
const masks = new Map<string, Uint8ClampedArray>()
const loading = new Map<string, Promise<void>>()
let maskCtx: CanvasRenderingContext2D | undefined
function maskFor(file: string) {
  let data = masks.get(file)
  if (data) return data
  const img = images.get(file)
  if (!img) return undefined
  if (!maskCtx) {
    const layer = document.createElement('canvas')
    layer.width = layer.height = MASK_SIZE
    maskCtx = layer.getContext('2d', { willReadFrequently: true })!
  }
  maskCtx.clearRect(0, 0, MASK_SIZE, MASK_SIZE)
  maskCtx.drawImage(img, 0, 0, MASK_SIZE, MASK_SIZE)
  data = maskCtx.getImageData(0, 0, MASK_SIZE, MASK_SIZE).data
  masks.set(file, data)
  return data
}
function load(file: string) {
  if (images.has(file)) return Promise.resolve()
  let task = loading.get(file)
  if (!task) {
    task = (async () => {
      const img = new Image()
      img.src = file.startsWith('file:') ? file : '../assets/' + file
      await img.decode()
      images.set(file, img)
    })().finally(() => loading.delete(file))
    loading.set(file, task)
  }
  return task
}
let wornFrames: Record<string, string> = {},
  ornament: Accessory | undefined
let pruneTextures = false
let costumeGeneration = 0,
  flashAt = -1000
async function dress(value: Closet, celebrate: boolean) {
  const generation = ++costumeGeneration
  const next =
    value.outfits.find((o) => o.id === value.look.outfit)?.frames ?? {}
  const item = value.accessories.find((a) => a.id === value.look.accessory)
  const firstKey = config ? config.states.idle.frames[0] : 'sprites/idle_open.png'
  const urgent: string[] = []
  if (next[firstKey]) urgent.push(next[firstKey])
  if (item?.file) urgent.push(item.file)
  await Promise.all(
    urgent.map(async (file) => {
      if (!images.has(file))
        try {
          await load(file)
        } catch {
          /* default frame stays available */
        }
    }),
  )
  if (generation !== costumeGeneration) return
  pruneTextures = true
  wornFrames = next
  ornament = item
  const rest = Object.values(next).filter((file) => !images.has(file))
  if (rest.length)
    void Promise.all(rest.map((file) => load(file).catch(() => {})))
  if (celebrate) {
    flashAt = performance.now()
    for (let i = 0; i < 20; i++)
      particles.push({
        t: flashAt + random(0, 280),
        dx: random(-0.55, 0.55),
        dy: random(0.36, 0.96),
        kind: i % 2 ? 'white_petal' : 'violet_sparkle',
      })
    void line(
      pick([
        '换上这件感觉怎么样？很合身吧。',
        '看，星光也跟着换了颜色。',
        '好啦，今天就这样陪着你吧。',
      ]),
      3200,
    )
  }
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
let zones: Zone[] = [],
  state: PublicState
const streak = new Streak()
let recentDrags: number[] = []
let selected: Zone | undefined, pressedZone: Zone | undefined
let audio: HTMLAudioElement | undefined,
  sequence = 0,
  ringUntil = 0
const star = document.querySelector<HTMLButtonElement>('#star')!
star.onclick = () => api.panel('chat')
function stopAudio() {
  sequence++
  if (audio) {
    audio.pause()
    URL.revokeObjectURL(audio.src)
    audio = undefined
  }
  bubble.classList.remove('playing')
}
async function line(text: string, ms: number, trigger?: string) {
  stopAudio()
  const id = sequence
  bubble.querySelector('span')!.textContent = text
  shownUntil = performance.now() + ms
  if (!state.voice || !state.volume) return
  if (trigger === undefined) {
    void api.request('stopVoice')
    return
  }
  try {
    const bytes = await api.request('speak', { trigger, text })
    if (!bytes || id !== sequence) return
    const player = (audio = new Audio(
      URL.createObjectURL(
        new Blob([bytes], {
          type: bytes[0] === 82 ? 'audio/wav' : 'audio/mpeg',
        }),
      ),
    ))
    player.volume = state.volume / 100
    player.onended = player.onerror = () => {
      if (id === sequence) stopAudio()
    }
    await player.play()
    if (id === sequence) {
      bubble.classList.add('playing')
      shownUntil = Math.max(
        shownUntil,
        performance.now() + player.duration * 1000,
      )
    }
  } catch {
    if (id === sequence) stopAudio()
  }
}
function say(key: Dialogue, ms = 3600) {
  void line(
    pick(config.dialogues[key]),
    ms,
    key === 'drag_start' ? 'drag' : key,
  )
  if (key === 'focus_break') eventReply('focus_completed', 1)
}
function answer(turn: Turn) {
  if (!press && pose !== 'fall_glide') {
    const action =
      turn.command === 'cast_canopy'
        ? 'skill_canopy'
        : turn.action === 'walk' && (!opt.roam || focusing)
          ? 'idle'
          : turn.action
    change(action, action === 'sleep' ? 0 : 3600, turn.particles)
    if (turn.vfx === 'thorns_ring') ringUntil = performance.now() + 3600
  }
  void line(turn.reply, Math.max(4800, turn.reply.length * 135), '')
}
async function eventReply(id: string, count: number) {
  if (!state.enabled) return
  const n = sequence
  const turn = await api.request('event', { id, count })
  if (turn && sequence === n && !press && pose !== 'fall_glide') answer(turn)
}
function touch(
  zone: Zone | undefined,
  feedback = streak.touch(zone, performance.now()),
) {
  if (!zone || !feedback) {
    happy()
    return
  }
  if (pose === 'fall_glide') y = ground()
  const sprite = config.states[feedback.action]
  change(
    feedback.action,
    'duration_ms' in sprite ? sprite.duration_ms : 2500,
    zone.particles,
  )
  void line(pick(zone.local_dialogues), 3600, zone.id)
  void eventReply(zone.id, feedback.count)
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
function change(next: Pose, ms = 0, particle?: string) {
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
  if (
    particle !== 'none' &&
    (particle || next === 'happy' || next === 'skill_canopy')
  ) {
    const n = next === 'happy' ? Math.floor(random(6, 11)) : 16
    const types = particle
      ? [particle]
      : next === 'skill_canopy'
        ? config.states.skill_canopy.particles
        : config.states.happy.particles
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
  const now = performance.now()
  if (pose === 'drag') {
    recentDrags = recentDrags.filter((t) => now - t < 10000)
    recentDrags.push(now)
  }
  press = undefined
  if (ground() - y > 40) {
    vy = 0
    fallX = x
    change('fall_glide')
    say('fall_glide', 2200)
  } else {
    y = ground()
    change('idle')
    checkDrags()
  }
}
function checkDrags() {
  if (recentDrags.length >= 3) {
    recentDrags = []
    void eventReply('drag_repeated', 3)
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
      touch(zones.find((z) => z.id === 'head'))
    }
  }
}
window.onpointerdown = (e) => {
  if (e.target === star || !hit || opt.pass) return
  cursor = { x: e.screenX, y: e.screenY }
  updateHit()
  if (!hit) return
  pressedZone = selected
  stopAudio()
  if (state.voice) void api.request('stopVoice')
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
    streak.touch(undefined, performance.now())
    lastClick = -1000
    release()
    return
  }
  press = undefined
  if (waking) return
  const t = performance.now()
  const zone = pressedZone
  const feedback = streak.touch(zone, t)
  // Keep the classic double-click unless it reaches a zone-specific threshold.
  if (t - lastClick < 320) {
    clearTimeout(clickTimer)
    lastClick = -1000
    if (zone && feedback && feedback.count >= zone.streak_threshold)
      touch(zone, feedback)
    else skill()
  } else {
    lastClick = t
    clickTimer = window.setTimeout(() => {
      if (!press) touch(zone, feedback)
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
      checkDrags()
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
    if (r >= 0.9) {
      greet()
      const hour = new Date().getHours()
      if (hour >= 23 || hour < 5) void eventReply('late_night_care', 1)
    } else if (r >= 0.6 && opt.roam) {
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
    if (p.kind === 'sleep_zzz') {
      ctx.fillStyle = '#fff'
      ctx.font = '16px serif'
      ctx.fillText('z', 0, 0)
    } else if (p.kind === 'white_petal') {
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
  const u = Math.floor((point.x * MASK_SIZE) / size),
    v = Math.floor((point.y * MASK_SIZE) / size)
  const mask =
    u >= 0 && v >= 0 && u < MASK_SIZE && v < MASK_SIZE
      ? maskFor(file)
      : undefined
  const alpha = mask ? mask[(v * MASK_SIZE + u) * 4 + 3] : 0
  selected = locate(zones, point.x / size, point.y / size, alpha)
  const overStar =
    !star.hidden &&
    Math.hypot(
      cursor.x - originX - star.offsetLeft - 15,
      cursor.y - originY - star.offsetTop - 15,
    ) < 15
  const active = !!press || (!opt.pass && (alpha > 20 || overStar))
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
    case 'shy_pout':
    case 'poke_face': {
      const m = s[pose].motion,
        w = wave(a, m.period_ms)
      angle = m.tilt_deg * w
      lift = m.amplitude_y_px * w
      break
    }
    case 'tease_feet':
    case 'tickle_belly': {
      const m = s[pose].motion
      lift =
        m.hop_height_px *
        Math.abs(wave(a, 2 * m.period_ms)) *
        Math.exp(-a / 1500)
      break
    }
    case 'thinking':
    case 'hold_hand': {
      const m = s[pose].motion,
        w = wave(a, m.period_ms)
      lift = m.amplitude_y_px * w
      sy += m.scale_y_amp * w
      break
    }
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
      file = walkFrame(s.walk, a)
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
  if (pose === 'skill_canopy' || focusing || t < ringUntil) {
    const r = config.vfx.thorns_ring
    const width =
      size *
      (r.pulse_scale_min +
        (r.pulse_scale_max - r.pulse_scale_min) *
          (0.5 + 0.5 * wave(t, r.pulse_period_ms)))
    ctx.save()
    ctx.globalAlpha = Math.max(
      t < ringUntil ? 0.85 : focusing ? 0.25 : 0,
      pose === 'skill_canopy' ? clamp(Math.min(a, until - t) / 400, 0, 1) : 0,
    )
    ctx.translate(cx, cy - size * 0.49 - lift)
    ctx.rotate((t * r.rotate_deg_per_sec * Math.PI) / 180000)
    const ringImg = images.get(r.file)
    if (ringImg) ctx.drawImage(ringImg, -width / 2, -width / 2, width, width)
    ctx.restore()
  }
  ctx.save()
  ctx.translate(cx, cy - size * 0.465 - lift)
  ctx.rotate((angle * Math.PI) / 180)
  ctx.scale(sx, sy)
  ctx.translate(-size / 2, -size / 2)
  file = dressedFrame(file, wornFrames, (url) => images.has(url))
  const spriteImg =
    images.get(file) ?? images.get(config.states.idle.frames[0])
  if (spriteImg) ctx.drawImage(spriteImg, 0, 0, size, size)
  const at = placement(ornament, pose, size)
  if (at) {
    const img = images.get(at.file)
    if (img) drawAccessory(ctx, img, at)
  }
  if (t - flashAt < 650) {
    ctx.save()
    const glow = ctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size * 0.5,
    )
    glow.addColorStop(0, '#dab1ff')
    glow.addColorStop(1, '#8c46ff00')
    ctx.globalAlpha =
      0.55 * Math.sin(Math.PI * clamp((t - flashAt) / 650, 0, 1))
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, size, size)
    ctx.restore()
  }
  if (state.debug) {
    ctx.lineWidth = 1
    for (const z of zones) {
      const r = z.rect
      ctx.strokeStyle = z === selected ? '#ffe48f' : '#66f5ff'
      ctx.strokeRect(r.x * size, r.y * size, r.w * size, r.h * size)
    }
  }
  star.hidden =
    opt.pass ||
    !!press ||
    Math.hypot(cursor.x - x, cursor.y - y + size / 2) > size * 0.83
  star.style.left = clamp(cx + size * 0.37 - 15, 4, innerWidth - 34) + 'px'
  star.style.top = clamp(cy - size * 0.81, 4, innerHeight - 34) + 'px'
  inverse = ctx.getTransform().inverse()
  currentFile = file
  // Evict previous outfit textures only after the new hit mask is active.
  if (pruneTextures) {
    pruneTextures = false
    const active = new Set(Object.values(wornFrames))
    for (const key of images.keys())
      if (key.startsWith('file:') && !active.has(key)) {
        images.delete(key)
        masks.delete(key)
      }
  }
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
    zones = e.zones
    state = e.state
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
    const firstFrame = config.states.idle.frames[0]
    const activeOutfit = e.closet.outfits.find(
      (o) => o.id === e.closet.look.outfit,
    )
    const activeAcc = e.closet.accessories.find(
      (a) => a.id === e.closet.look.accessory,
    )
    const initialFiles = [firstFrame]
    if (activeOutfit?.frames[firstFrame])
      initialFiles.push(activeOutfit.frames[firstFrame])
    if (activeAcc?.file) initialFiles.push(activeAcc.file)
    await Promise.all(initialFiles.map((f) => load(f).catch(() => {})))
    wornFrames = activeOutfit?.frames ?? {}
    ornament = activeAcc
    x = right() - 36
    y = ground()
    interact()
    change('idle')
    greet()
    draw(performance.now())
    api.ready()
    requestAnimationFrame(frame)
    const restFiles = [
      ...Object.values(config.states).flatMap((s) => s.frames),
      config.vfx.thorns_ring.file,
      ...Object.values(wornFrames),
    ].filter((f) => !images.has(f))
    void Promise.all(restFiles.map((f) => load(f).catch(() => {})))
  } else if (!config) return
  else if (e.kind === 'state') {
    state = e.state
    if (!state.voice || !state.volume) stopAudio()
    else if (audio) audio.volume = state.volume / 100
  } else if (e.kind === 'thinking') {
    interact()
    if (!press && pose !== 'fall_glide') change('thinking', 24000)
    void line('···', 24000)
  } else if (e.kind === 'notice') {
    if (pose === 'thinking') change('idle')
    void line(e.text, 5200)
  } else if (e.kind === 'answer') answer(e.turn)
  else if (e.kind === 'cursor') {
    if (!press) {
      pointer(e.x, e.y)
      updateHit()
    }
  } else if (e.kind === 'area') {
    const next = e.area
    if (
      area.x === next.x &&
      area.y === next.y &&
      area.width === next.width &&
      area.height === next.height
    )
      return
    area = next
    if (!press && pose !== 'fall_glide') y = ground()
    limit()
  } else if (e.kind === 'settings') {
    const old = opt
    opt = e.options
    const changed = old.outfit !== opt.outfit || old.accessory !== opt.accessory
    void dress(e.closet, changed)
    if (old.size !== opt.size || (!old.pass && opt.pass && press)) {
      press = undefined
      if (pose === 'drag' || pose === 'fall_glide') change('idle')
      y = ground()
      limit()
    }
    if (pose === 'walk' && !opt.roam) change('idle')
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
