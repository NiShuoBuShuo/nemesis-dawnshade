import { layout, sameRect } from './windowLayout'
import { scanOutfits, wardrobe, selection } from './wardrobe'
import {
  mkdirSync,
  watch,
  FSWatcher,
  copyFileSync,
  mkdtempSync,
  rmSync,
  openSync,
  readSync,
  closeSync,
} from 'node:fs'
import { companion, zones } from './companion'
let partner: ReturnType<typeof companion>
import {
  app,
  shell,
  BrowserWindow,
  ipcMain,
  screen,
  Tray,
  Menu,
  nativeImage,
  MenuItemConstructorOptions,
} from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const root = join(__dirname, '..')
const config: Manifest = JSON.parse(
  readFileSync(join(root, 'assets/assets_manifest.json'), 'utf8'),
)
const smoke = process.argv.includes('--smoke')
const mac = process.platform === 'darwin'
app.setName(config.character_cn)
if (mac) app.commandLine.appendSwitch('use-mock-keychain')
let win: BrowserWindow, tray: Tray, area: Area
const personal = join(app.getPath('userData'), 'outfits')
const roots = smoke
  ? [join(root, 'assets/outfits')]
  : [join(root, 'assets/outfits'), personal]
let outfits: Outfit[] = []
const options: Settings = {
  outfit: wardrobe.default_outfit,
  accessory: wardrobe.default_accessory,
  size: config.canvas.default_display_size,
  roam: true,
  top: true,
  pass: false,
}
const prefs = join(app.getPath('userData'), 'settings.json')
if (!smoke)
  try {
    const saved = JSON.parse(readFileSync(prefs, 'utf8'))
    options.outfit = saved.outfit ?? options.outfit
    options.accessory = saved.accessory ?? options.accessory
    if ([160, 220, 300].includes(saved.size)) options.size = saved.size
    for (const key of ['roam', 'top', 'pass'] as const)
      if (typeof saved[key] === 'boolean') options[key] = saved[key]
  } catch {}
let hit = false,
  quitting = false,
  phase: 'focus' | 'break' | null = null,
  deadline = 0
let tickInterval: NodeJS.Timeout | undefined
let cursorInterval: NodeJS.Timeout | undefined
let watchDebounce: NodeJS.Timeout | undefined
const watchers: FSWatcher[] = []
function alive() {
  return (
    !quitting &&
    !!win &&
    !win.isDestroyed() &&
    !win.webContents.isDestroyed()
  )
}
function trayAlive() {
  return !quitting && !!tray && !tray.isDestroyed()
}
function send(event: PetEvent) {
  if (alive()) win.webContents.send('pet', event)
}
function action(name: Extract<PetEvent, { kind: 'action' }>['name']) {
  send({ kind: 'action', name })
}
function mouse() {
  if (alive()) win.setIgnoreMouseEvents(options.pass || !hit)
}
function apply(change: Partial<Settings>) {
  if (quitting) return
  Object.assign(options, change)
  if (alive()) win.setAlwaysOnTop(options.top, 'floating')
  mouse()
  send({ kind: 'settings', options, closet: closet() })
  partner?.syncCloset(closet())
  try {
    if (!smoke) writeFileSync(prefs, JSON.stringify(options))
  } catch (e) {
    console.warn(e)
  }
  updateMenu()
}
function show() {
  if (!alive()) return
  win.showInactive()
  action('wake')
  updateMenu()
}
function timer(minutes: number) {
  phase = minutes ? 'focus' : null
  deadline = Date.now() + minutes * 60000
  if (minutes) show()
  action(phase || 'stop')
  updateMenu()
}
function tick() {
  if (!phase) return
  if (Date.now() >= deadline) {
    if (phase === 'focus') {
      phase = 'break'
      deadline = Date.now() + 300000
      show()
      action('break')
    } else timer(0)
    updateMenu()
  }
  const seconds = Math.ceil((deadline - Date.now()) / 1000)
  const label = phase
    ? (phase === 'focus' ? '专注 ' : '休息 ') +
      Math.floor(seconds / 60) +
      ':' +
      String(seconds % 60).padStart(2, '0')
    : ''
  if (mac) tray.setTitle(label)
  tray.setToolTip(config.character_cn + ' ' + label)
}
function menu() {
  const check = (
    label: string,
    key: 'top' | 'pass' | 'roam',
  ): MenuItemConstructorOptions => ({
    label,
    type: 'checkbox',
    checked: options[key],
    click: () => apply({ [key]: !options[key] }),
  })
  return Menu.buildFromTemplate([
    { label: '奈美西斯 · 曜影', enabled: false },
    closetMenu(),
    ...partner.menus(),
    {
      label: '✦  展开荆棘华盖',
      click: () => {
        show()
        action('skill')
      },
    },
    { type: 'separator' },
    ...[25, 45].map((n) => ({
      label: '专注守护  ·  ' + n + ' 分钟',
      click: () => timer(n),
    })),
    {
      label: phase === 'break' ? '结束休息' : '停止专注',
      enabled: !!phase,
      click: () => timer(0),
    },
    { type: 'separator' },
    {
      label: '角色大小',
      submenu: [160, 220, 300].map((size, i) => ({
        label: ['小', '中', '大'][i] + '  ·  ' + size + ' px',
        type: 'radio' as const,
        checked: size === options.size,
        click: () => apply({ size }),
      })),
    },
    check('自由巡游', 'roam'),
    check('窗口置顶', 'top'),
    check('鼠标穿透', 'pass'),
    { type: 'separator' },
    {
      label: win.isVisible() ? '隐藏角色' : '显示角色',
      click: () => {
        if (win.isVisible()) {
          win.hide()
          updateMenu()
        } else show()
      },
    },
    { label: '退出奈美西斯', click: () => app.quit() },
  ])
}
function updateMenu() {
  if (!trayAlive() || !alive()) return
  tray.setContextMenu(menu())
  if (!phase) {
    if (mac) tray.setTitle('')
    tray.setToolTip(config.character_cn)
  }
}
function bounds() {
  if (!alive()) return
  const next = screen.getPrimaryDisplay().workArea
  const target = layout(area, next, () => win.getBounds())
  if (target === undefined) return
  const initial = !area
  area = next
  if (target) win.setBounds(target, false)
  if (!initial) send({ kind: 'area', area })
}
function closet(): Closet {
  return {
    look: { outfit: options.outfit, accessory: options.accessory },
    outfits,
    accessories: wardrobe.accessories,
  }
}
const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
function isPng(path: string) {
  let fd = -1
  try {
    fd = openSync(path, 'r')
    const head = Buffer.alloc(24)
    return (
      readSync(fd, head, 0, 24, 0) === 24 &&
      head.subarray(0, 8).equals(PNG_SIG) &&
      head.readUInt32BE(16) > 0 &&
      head.readUInt32BE(20) > 0
    )
  } catch {
    return false
  } finally {
    if (fd >= 0) closeSync(fd)
  }
}
function refreshOutfits(initial = false) {
  const found = scanOutfits(roots, config, isPng)
  if (!initial && JSON.stringify(found) === JSON.stringify(outfits)) return
  outfits = found
  const look = selection(outfits, options)
  if (initial) Object.assign(options, look)
  else apply(look)
}
function choose(look: Partial<Look>) {
  const next = selection(outfits, { ...closet().look, ...look })
  if (next.outfit !== options.outfit || next.accessory !== options.accessory)
    apply(next)
}
function watchOutfits() {
  if (smoke || quitting) return
  mkdirSync(personal, { recursive: true })
  for (const folder of roots)
    try {
      const w = watch(folder, { recursive: true, persistent: false }, () => {
        if (quitting) return
        clearTimeout(watchDebounce)
        watchDebounce = setTimeout(() => {
          if (!quitting) refreshOutfits()
        }, 350)
      })
      w.on('error', () => console.warn('衣柜目录监听中断，可通过菜单刷新'))
      watchers.push(w)
    } catch {
      /* Manual refresh is also available. */
    }
}
function cleanup() {
  if (quitting) return
  quitting = true
  if (tickInterval) {
    clearInterval(tickInterval)
    tickInterval = undefined
  }
  if (cursorInterval) {
    clearInterval(cursorInterval)
    cursorInterval = undefined
  }
  if (watchDebounce) {
    clearTimeout(watchDebounce)
    watchDebounce = undefined
  }
  while (watchers.length) {
    try {
      watchers.pop()?.close()
    } catch {}
  }
  screen.removeListener('display-metrics-changed', bounds)
  screen.removeListener('display-removed', bounds)
  partner?.dispose()
  if (tray && !tray.isDestroyed()) tray.destroy()
}
function closetMenu(): MenuItemConstructorOptions {
  return {
    label: '曜影衣柜',
    submenu: [
      { label: '发饰', enabled: false },
      ...wardrobe.accessories.map((a) => ({
        label: a.name_cn,
        type: 'radio' as const,
        checked: a.id === options.accessory,
        click: () => choose({ accessory: a.id }),
      })),
      { type: 'separator' },
      { label: '时装', enabled: false },
      ...outfits.map((o) => ({
        label: o.name,
        type: 'radio' as const,
        checked: o.id === options.outfit,
        click: () => choose({ outfit: o.id }),
      })),
      { type: 'separator' },
      { label: '打开时装目录…', click: () => void shell.openPath(personal) },
      { label: '刷新衣柜', click: () => refreshOutfits() },
    ],
  }
}
async function start() {
  const icon = nativeImage.createFromPath(
    join(root, 'assets', config.ui.app_icon),
  )
  app.dock?.hide()
  win = new BrowserWindow({
    show: false,
    acceptFirstMouse: true,
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    fullscreenable: false,
    focusable: false,
    skipTaskbar: true,
    icon,
    webPreferences: {
      autoplayPolicy: 'no-user-gesture-required',
      backgroundThrottling: false,
      preload: join(__dirname, 'preload.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  win.setAlwaysOnTop(options.top, 'floating')
  win.setVisibleOnAllWorkspaces(true, {
    visibleOnFullScreen: true,
    skipTransformProcessType: true,
  })
  mouse()
  refreshOutfits(true)
  partner = companion(
    win,
    send,
    updateMenu,
    (cmd) => {
      if (cmd.startsWith('start_focus:')) timer(Number(cmd.split(':')[1]))
      else if (cmd === 'stop_focus') timer(0)
      else if (cmd === 'toggle_walk') apply({ roam: !options.roam })
      else if (cmd === 'cast_canopy') action('skill')
    },
    smoke,
    closet,
    choose,
  )
  tray = new Tray(icon.resize({ width: 18, height: 18 }))
  updateMenu()
  if (!mac) tray.on('click', () => tray.popUpContextMenu())
  bounds()
  screen.on('display-metrics-changed', bounds)
  screen.on('display-removed', bounds)
  ipcMain.on('move', (_, x, y) => {
    if (!alive() || !Number.isFinite(x) || !Number.isFinite(y)) return
    const cur = win.getBounds()
    if (
      (cur.x !== x || cur.y !== y) &&
      x >= area.x &&
      y >= area.y &&
      x + cur.width <= area.x + area.width &&
      y + cur.height <= area.y + area.height
    )
      win.setPosition(x, y, false)
  })
  ipcMain.on('hit', (_, active) => {
    hit = active
    mouse()
  })
  ipcMain.on('menu', () => {
    if (alive()) menu().popup({ window: win })
  })
  ipcMain.on('ready', () => {
    if (!alive()) return
    watchOutfits()
    win.showInactive()
    updateMenu()
    if (!tickInterval) tickInterval = setInterval(tick, 500)
    let last = ''
    if (!smoke) {
      if (!cursorInterval)
        cursorInterval = setInterval(() => {
          if (!alive() || !win.isVisible() || options.pass) return
          const { x, y } = screen.getCursorScreenPoint()
          const id = x + ',' + y
          if (id !== last) {
            send({ kind: 'cursor', x, y })
            last = id
          }
        }, 20)
    } else
      runSmoke().catch((error) => {
        console.error(error)
        app.exit(1)
      })
  })
  win.webContents.on('console-message', (info) => {
    if (info.level === 'error') console.error(info.message)
  })
  await win.loadFile(join(root, 'src/index.html'))
  send({
    kind: 'init',
    closet: closet(),
    zones,
    state: partner.state(),
    area,
    config,
    options,
  })
}
if (smoke) setTimeout(() => app.exit(1), 20000)
app.on('before-quit', cleanup)
app.on('will-quit', cleanup)
for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    cleanup()
    app.quit()
  })
}
if (!smoke && !app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    if (alive()) show()
  })
  app
    .whenReady()
    .then(start)
    .catch((e) => {
      console.error(e)
      app.exit(1)
    })
}

async function runSmoke() {
  const js = (script: string) => win.webContents.executeJavaScript(script)
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
  async function expect(pose: Pose) {
    await wait(130)
    const actual = await js('document.body.dataset.pose')
    if (actual !== pose) throw Error('Expected ' + pose + ' got ' + actual)
    console.log('ok', pose)
  }
  await expect('idle')
  if (!(await js('Math.abs(y-area.y-area.height)<10')))
    throw Error('feet above work area')
  const point = await js('({x:Math.round(x),y:Math.round(y-140)})')
  send({ kind: 'cursor', ...point })
  await wait(250)
  if (!hit) throw Error('missed character')
  send({ kind: 'cursor', x: point.x - 107, y: point.y })
  await wait(250)
  if (hit) throw Error('blocked transparent pixel')
  send({ kind: 'cursor', ...point })
  await wait(250)
  const b = win.getBounds()
  const pos = { x: point.x - b.x, y: point.y - b.y }
  const mouseEvent = (type: 'mouseDown' | 'mouseUp' | 'mouseMove', dy = 0) =>
    win.webContents.sendInputEvent({
      type,
      globalX: point.x,
      globalY: point.y + dy,
      x: pos.x,
      y: pos.y + dy,
      button: 'left',
      clickCount: 1,
      modifiers: type === 'mouseMove' ? ['leftbuttondown'] : [],
    })
  mouseEvent('mouseDown')
  mouseEvent('mouseUp')
  await wait(380)
  await expect('poke_face')
  await js('touch(zones[0]);touch(zones[0])')
  await expect('shy_pout')
  await js("change('idle')")
  await wait(120)
  mouseEvent('mouseDown')
  await wait(30)
  mouseEvent('mouseMove', -90)
  await expect('drag')
  mouseEvent('mouseUp', -90)
  await expect('fall_glide')
  await wait(1300)
  send({ kind: 'cursor', ...point })
  await expect('idle')
  mouseEvent('mouseDown')
  mouseEvent('mouseUp')
  await wait(90)
  mouseEvent('mouseDown')
  mouseEvent('mouseUp')
  await expect('skill_canopy')
  const stable = win.getBounds()
  for (let i = 0; i < 12; i++) {
    bounds()
    send({ kind: 'area', area: { ...area } })
  }
  await wait(100)
  if (
    !sameRect(stable, win.getBounds()) ||
    !(await js('Number.isFinite(originX)&&Number.isFinite(originY)'))
  )
    throw Error('display reset')
  choose({ accessory: 'thorn_crown' })
  await wait(250)
  if (!(await js("ornament?.id==='thorn_crown'&&images.has(ornament.file)")))
    throw Error('crown')
  await js("dir=-1;change('walk',2200)")
  await expect('walk')
  const seen = new Set<string>()
  for (let i = 0; i < 24 && seen.size < 4; i++) {
    const frame = await js('currentFile')
    if (config.states.walk.frames.includes(frame)) seen.add(frame)
    await wait(45)
  }
  if (!config.states.walk.frames.every((f) => seen.has(f)))
    throw Error('walk cycle: ' + [...seen])
  console.log('ok stable display, crown, four walk frames')
  await js('lastInteraction=performance.now()-181000')
  await expect('sleep')
  timer(25)
  await expect('skill_canopy')
  await wait(500)

  deadline = Date.now() - 1
  tick()
  await expect('alert_focus')
  if (phase !== 'break') throw Error('missing break')
  deadline = Date.now() - 1
  tick()
  if (phase) throw Error('timer failed to stop')
  for (const name of [
    'shy_pout',
    'tickle_belly',
    'tease_feet',
    'hold_hand',
    'thinking',
  ] as const) {
    await js("change('" + name + "',900)")
    await expect(name)
  }
  partner.panel('volume')
  await wait(850)
  const settings = BrowserWindow.getAllWindows().find((w) => w !== win)!
  const inspect = (source: string) =>
    settings.webContents.executeJavaScript(source)
  if (
    !(await inspect(
      "document.querySelector('#volume').offsetWidth>0 && !document.querySelector('#voice').checked && !document.querySelector('#vision').checked",
    ))
  )
    throw Error('settings defaults')
  await inspect(
    "document.querySelector('#volume').value=39;document.querySelector('#save').click()",
  )
  await wait(250)
  if (partner.state().volume !== 39) throw Error('settings save failed')
  await inspect(
    "document.querySelector('#wardrobeTab').click();document.querySelectorAll('#accessories button')[2].click()",
  )
  await wait(450)
  if (
    options.accessory !== 'gothic_cat_ears' ||
    !(await js("ornament.id==='gothic_cat_ears'&&images.has(ornament.file)"))
  )
    throw Error('wardrobe panel')
  choose({ accessory: 'none' })
  settings.close()
  await wait(150)
  partner.panel('chat')
  await wait(700)
  const chat = BrowserWindow.getAllWindows().find((w) => w !== win)!
  if (
    !(await chat.webContents.executeJavaScript(
      "document.querySelector('#eye').disabled",
    ))
  )
    throw Error('vision enabled')
  await chat.webContents.executeJavaScript(
    "document.querySelector('#message').value='test';document.forms[0].requestSubmit()",
  )
  await wait(350)
  if (!(await js("bubble.textContent.includes('伴侣设置')")))
    throw Error('offline notice')
  console.log('ok settings, volume, chat, offline notice')
  // Use a supplied sprite as a partial pack to exercise real file decoding.
  const tmp = mkdtempSync(join(app.getPath('temp'), 'dawn-smoke-'))
  try {
    const folder = join(tmp, 'partial', 'sprites')
    mkdirSync(folder, { recursive: true })
    copyFileSync(
      join(root, 'assets/sprites/happy.png'),
      join(folder, 'idle_open.png'),
    )
    roots.push(tmp)
    refreshOutfits()
    const url = outfits.find((o) => o.id === 'partial')?.frames[
      'sprites/idle_open.png'
    ]
    choose({ outfit: 'partial' })
    await js("change('idle')")
    await wait(350)
    if (!url || (await js('currentFile')) !== url) throw Error('outfit texture')
    await js("change('hold_hand',1000)")
    await wait(160)
    if ((await js('currentFile')) !== 'sprites/hold_hand.png')
      throw Error('missing frame')
  } finally {
    roots.pop()
    rmSync(tmp, { recursive: true, force: true })
  }
  refreshOutfits()
  if (options.outfit !== wardrobe.default_outfit) throw Error('removed outfit')
  console.log('ok wardrobe panel, custom sprite and missing frame')
  app.exit(0)
}
