import { companion, zones } from './companion'
let partner: ReturnType<typeof companion>
import {
  app,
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
let win: BrowserWindow, tray: Tray, area: Area
const options: Settings = {
  size: config.canvas.default_display_size,
  roam: true,
  top: true,
  pass: false,
}
const prefs = join(app.getPath('userData'), 'settings.json')
if (!smoke)
  try {
    const saved = JSON.parse(readFileSync(prefs, 'utf8'))
    if ([160, 220, 300].includes(saved.size)) options.size = saved.size
    for (const key of ['roam', 'top', 'pass'] as const)
      if (typeof saved[key] === 'boolean') options[key] = saved[key]
  } catch {}
let hit = false,
  phase: 'focus' | 'break' | null = null,
  deadline = 0
function send(event: PetEvent) {
  win.webContents.send('pet', event)
}
function action(name: Extract<PetEvent, { kind: 'action' }>['name']) {
  send({ kind: 'action', name })
}
function mouse() {
  win.setIgnoreMouseEvents(options.pass || !hit)
}
function apply(change: Partial<Settings>) {
  Object.assign(options, change)
  win.setAlwaysOnTop(options.top, 'floating')
  mouse()
  send({ kind: 'settings', options })
  try {
    writeFileSync(prefs, JSON.stringify(options))
  } catch (e) {
    console.warn(e)
  }
  updateMenu()
}
function show() {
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
  tray.setContextMenu(menu())
  if (!phase) {
    if (mac) tray.setTitle('')
    tray.setToolTip(config.character_cn)
  }
}
function bounds() {
  area = screen.getPrimaryDisplay().workArea
  win.setBounds({
    ...area,
    width: Math.min(680, area.width),
    height: Math.min(460, area.height),
  })
  send({ kind: 'area', area })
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
  )
  tray = new Tray(icon.resize({ width: 18, height: 18 }))
  updateMenu()
  if (!mac) tray.on('click', () => tray.popUpContextMenu())
  bounds()
  screen.on('display-metrics-changed', bounds)
  screen.on('display-removed', bounds)
  ipcMain.on('move', (_, x, y) => {
    if (Number.isFinite(x) && Number.isFinite(y)) win.setPosition(x, y, false)
  })
  ipcMain.on('hit', (_, active) => {
    hit = active
    mouse()
  })
  ipcMain.on('menu', () => menu().popup({ window: win }))
  ipcMain.on('ready', () => {
    win.showInactive()
    updateMenu()
    setInterval(tick, 500)
    let last = ''
    if (!smoke)
      setInterval(() => {
        if (!win.isVisible() || options.pass) return
        const { x, y } = screen.getCursorScreenPoint()
        const id = x + ',' + y
        if (id !== last) {
          send({ kind: 'cursor', x, y })
          last = id
        }
      }, 20)
    else
      runSmoke().catch((error) => {
        console.error(error)
        app.exit(1)
      })
  })
  win.webContents.on('console-message', (info) => {
    if (info.level === 'error') console.error(info.message)
  })
  await win.loadFile(join(root, 'src/index.html'))
  send({ kind: 'init', zones, state: partner.state(), area, config, options })
}
if (smoke) setTimeout(() => app.exit(1), 20000)
if (!smoke && !app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    if (win) show()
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
  await js("change('walk',1000)")
  await expect('walk')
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
  app.exit(0)
}
