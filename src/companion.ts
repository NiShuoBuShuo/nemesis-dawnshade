import {
  app,
  BrowserWindow,
  ipcMain,
  safeStorage,
  globalShortcut,
  screen,
  MenuItemConstructorOptions,
} from 'electron'
import { join } from 'node:path'
import { readFileSync, writeFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { AIService, defaults, persona, validateUrl } from './aiService'
import { VoiceService } from './voiceService'
import {
  ReminderManager,
  createPetTools,
  fetchWeather,
  formatLocalWeatherBubble,
} from './miniAgent'
import {
  foreground,
  guardedCapture,
  primaryJPEG,
  PrivacyError,
  allowed,
  blocked,
} from './screenContext'
export const zones: Zone[] = JSON.parse(
  readFileSync(join(__dirname, '../assets/hitboxes.json'), 'utf8'),
).zones
export function companion(
  win: BrowserWindow,
  send: (event: PetEvent) => void,
  refresh: () => void,
  command: (value: string) => void,
  smoke: boolean,
  closet: () => Closet,
  choose: (value: Partial<Look>) => void,
) {
  const file = join(app.getPath('userData'), 'ai-config.json')
  const ai = new AIService(
    smoke ? '' : join(app.getPath('userData'), 'ai-memory.json'),
  )
  const reminders = new ReminderManager(
    smoke ? '' : join(app.getPath('userData'), 'reminders.json'),
  )
  const voice = new VoiceService(join(__dirname, '../assets/voice_clips'))
  let c = { ...defaults },
    cipher = '',
    job: AbortController | undefined,
    chat: BrowserWindow | undefined,
    settings: BrowserWindow | undefined,
    schedulerTimer: NodeJS.Timeout | undefined,
    lastBriefDate = ''
  const tools = createPetTools({
    getDefaultCity: () => c.weatherCity || '大阪',
    reminders,
  })
  if (!smoke)
    try {
      const saved = JSON.parse(readFileSync(file, 'utf8'))
      c = { ...c, ...saved.options }
      cipher = saved.cipher || ''
    } catch {}
  const key = () => {
    if (!cipher) return ''
    try {
      return safeStorage.decryptString(Buffer.from(cipher, 'base64'))
    } catch {
      return ''
    }
  }
  function state(): PublicState {
    const { enabled, debug, vision, volume, voice } = c
    return { enabled, debug, vision, volume, voice }
  }
  const notice = (text: string) => send({ kind: 'notice', text })
  function save(options: Companion, secret = cipher) {
    if (!smoke)
      writeFileSync(file, JSON.stringify({ options, cipher: secret }), {
        mode: 0o600,
      })
    if (job) {
      job.abort()
      job = undefined
      notice('设置已更新。')
    }
    voice.stop()
    c = options
    cipher = secret
    send({ kind: 'state', state: state() })
    settings?.webContents.send('pet', { kind: 'state', state: state() })
    refresh()
  }
  function panel(name: string) {
    if (name === 'volume') {
      panel('settings')
      const showVolume = () =>
        settings?.webContents.send('pet', { kind: 'volume' })
      if (settings?.webContents.isLoading())
        settings.webContents.once('did-finish-load', showVolume)
      else showVolume()
      return
    }
    if (name === 'chat' && chat) {
      chat.close()
      return
    }
    if (name === 'settings' && settings) {
      settings.show()
      settings.focus()
      return
    }
    const small = name === 'chat'
    const a = screen.getPrimaryDisplay().workArea,
      b = win.getBounds()
    const p = new BrowserWindow({
      show: false,
      width: small ? 420 : 660,
      height: small ? 66 : Math.min(748, a.height),
      resizable: !small,
      ...(small
        ? {
            frame: false,
            transparent: true,
            hasShadow: false,
            alwaysOnTop: true,
            type: 'panel',
            x: Math.round(
              Math.max(
                a.x,
                Math.min(a.x + a.width - 420, b.x + b.width / 2 - 210),
              ),
            ),
            y: a.y + a.height - 82,
          }
        : {
            title: '曜影 · 伴侣设置',
            backgroundColor: '#181424',
            minWidth: 540,
            minHeight: 460,
            autoHideMenuBar: true,
          }),
      webPreferences: {
        preload: join(__dirname, 'preload.js'),
        sandbox: true,
        contextIsolation: true,
      },
    })
    if (small) {
      chat = p
      p.on('blur', () => {
        if (!p.isDestroyed()) p.close()
      })
    } else settings = p
    p.on('closed', () => {
      if (p === chat) chat = undefined
      if (p === settings) settings = undefined
    })
    p.once('ready-to-show', () => {
      p.show()
      p.focus()
    })
    void p.loadFile(
      join(__dirname, small ? '../src/chat.html' : '../src/settings.html'),
    )
  }
  async function reportWeather(manual = false) {
    const city = (c.weatherCity || '大阪').trim()
    if (manual) {
      win.showInactive()
      send({ kind: 'thinking' })
    }
    try {
      const w = await fetchWeather(city)
      const fallback = formatLocalWeatherBubble(w)
      if (c.enabled && (cipher || local(c))) {
        const prompt =
          `请根据以下实时天气数据，用奈美西斯温柔简短的口吻向我播报（1-2句话）：` +
          `${w.city}当前${w.condition} ${w.tempC}°C，今日${w.minC}~${w.maxC}°C，降雨概率${w.rainProb}%${w.isRainy ? '（提醒带伞）' : ''}。`
        const turn = await ai.ask(
          c,
          key(),
          prompt,
          new AbortController().signal,
          'event',
        )
        win.showInactive()
        send({
          kind: 'answer',
          turn: { ...turn, action: 'alert_focus' },
        })
        return
      }
      win.showInactive()
      send({
        kind: 'answer',
        turn: {
          reply: fallback,
          action: 'alert_focus',
          particles: 'white_petal',
          vfx: 'none',
          command: 'none',
          mood_delta: 0,
          memory_note: '',
        },
      })
    } catch (err) {
      if (manual)
        notice(
          err instanceof Error
            ? err.message
            : '暂时查不到天气，请稍后再试。',
        )
    }
  }
  if (!smoke) {
    schedulerTimer = setInterval(() => {
      const due = reminders.popDue()
      if (due.length) {
        win.showInactive()
        const msg = due.map((d) => d.message).join('；')
        send({
          kind: 'answer',
          turn: {
            reply: `提醒时间到啦：${msg}`,
            action: 'alert_focus',
            particles: 'violet_sparkle',
            vfx: 'none',
            command: 'none',
            mood_delta: 0,
            memory_note: '',
          },
        })
      }
      if (c.weatherBrief && /^\d{2}:\d{2}$/.test(c.weatherTime || '')) {
        const now = new Date()
        const today = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`
        const hhmm =
          String(now.getHours()).padStart(2, '0') +
          ':' +
          String(now.getMinutes()).padStart(2, '0')
        if (hhmm === c.weatherTime && lastBriefDate !== today) {
          lastBriefDate = today
          void reportWeather(false)
        }
      }
    }, 15000)
  }
  function menus(): MenuItemConstructorOptions[] {
    return [
      { label: '与曜影对话    ⇧⌘N', click: () => panel('chat') },
      { label: '☀  播报当前天气', click: () => void reportWeather(true) },
      {
        label: '智能模式',
        type: 'checkbox',
        checked: c.enabled,
        click: () => {
          if (!c.enabled && !cipher && !local(c)) panel('settings')
          else save({ ...c, enabled: !c.enabled })
        },
      },
      {
        label: '原声语音',
        type: 'checkbox',
        checked: c.voice,
        click: () => save({ ...c, voice: !c.voice }),
      },
      {
        label: '音量 · ' + c.volume + '%',
        submenu: [0, 25, 50, 75, 100]
          .map((volume) => ({
            label: volume + '%',
            click: () => save({ ...c, volume }),
          }))
          .concat([{ label: '精细调节…', click: () => panel('volume') }]),
      },
      {
        label: '热区调试线框',
        type: 'checkbox',
        checked: c.debug,
        click: () => save({ ...c, debug: !c.debug }),
      },
      { label: '伴侣设置…', click: () => panel('settings') },
      { type: 'separator' },
    ]
  }
  function local(o: Companion) {
    try {
      return ['localhost', '127.0.0.1', '[::1]'].includes(
        new URL(o.base).hostname,
      )
    } catch {
      return false
    }
  }
  async function ask(text: string, mode: 'vision' | 'chat' | 'event') {
    if (mode !== 'event') win.showInactive()
    if (!c.enabled || (!cipher && !local(c))) {
      if (mode !== 'event') notice('请在伴侣设置中配置模型并开启智能模式。')
      return
    }
    if (mode === 'event' && job) return
    job?.abort()
    const controller = (job = new AbortController())
    const signal = controller.signal
    if (mode !== 'event') {
      win.showInactive()
      send({ kind: 'thinking' })
    }
    try {
      let title = '',
        image = ''
      if (mode === 'vision' || (mode === 'chat' && c.title)) {
        await delay(350)
        signal.throwIfAborted()
        if (mode === 'vision')
          image = await guardedCapture(c, foreground, () => {
            signal.throwIfAborted()
            return primaryJPEG()
          })
        else {
          const front = await foreground()
          if (front && allowed(front, c.blacklist))
            title = (front.app + ' — ' + front.title).slice(0, 220)
        }
      }
      signal.throwIfAborted()
      const turn = await ai.ask(
        c,
        key(),
        text,
        signal,
        mode,
        title,
        image,
        mode === 'chat' ? tools : undefined,
      )
      if (signal.aborted) return
      if (mode === 'event') return turn
      if (turn.command !== 'none') command(turn.command)
      send({ kind: 'answer', turn })
    } catch (e) {
      if (!signal.aborted && mode !== 'event') {
        const msg =
          e instanceof PrivacyError
            ? e.message
            : e instanceof Error && e.name === 'TimeoutError'
              ? '模型响应超时，请稍后再试或切换更快的模型。'
              : e instanceof Error &&
                  /^(HTTP |请使用|模型返回为空)/.test(e.message)
                ? e.message
                : '暂时联系不上模型，请检查连接与模型配置。'
        notice(msg)
      }
    } finally {
      if (job === controller) job = undefined
    }
  }
  ipcMain.on('panel', (e, name) => {
    if (e.sender === chat?.webContents && name === 'close') chat?.close()
    if (
      (e.sender === win.webContents || e.sender === chat?.webContents) &&
      ['chat', 'settings'].includes(name)
    )
      panel(name)
  })
  ipcMain.handle('request', async (e, method, data) => {
    if (e.sender === win.webContents) {
      if (method === 'dress') {
        choose(data)
        return closet()
      }
      if (method === 'stopVoice') {
        voice.stop()
        return
      }
      if (method === 'speak' && c.voice)
        return voice.speak(c, data.trigger, data.text.slice(0, 180))
      if (method === 'event' && c.enabled) {
        const zone = zones.find((z) => z.id === data.id)
        const prompt = zone
          ? zone.llm_hint + '，这是十秒内第' + Number(data.count) + '次。'
          : persona.event_prompts[data.id as keyof typeof persona.event_prompts]
        if (typeof prompt === 'string' && ai.cooldown.take(zone?.id || 'auto'))
          return ask(prompt, 'event')
      }
      return
    }
    if (e.sender === chat?.webContents) {
      if (method === 'status') return state()
      if (method === 'chat') {
        chat?.close()

        void ask(
          String(data.text).slice(0, 1500),
          data.vision ? 'vision' : 'chat',
        )
      }
      return
    }
    if (e.sender !== settings?.webContents) return
    if (method === 'closet') return closet()
    if (method === 'dress') {
      choose(data)
      return closet()
    }
    if (method === 'read')
      return {
        options: c,
        hasKey: !!cipher,
        notes: ai.notes,
        history: ai.history
          .slice(-20)
          .map((m) => (m.role === 'user' ? '我 · ' : '曜影 · ') + m.content),
        profiles: persona.provider_defaults.preset_profiles,
        blocked,
      } satisfies PanelData
    if (method === 'clear') {
      job?.abort()
      ai.clear()
      notice('已清空记忆。')
      return
    }
    try {
      const o: Companion = { ...defaults }
      for (const k of Object.keys(defaults) as (keyof Companion)[]) {
        const v = data.options[k]
        if (typeof v !== typeof defaults[k]) return '请检查各项输入。'
        Object.assign(o, { [k]: v })
      }
      o.base = validateUrl(o.base)
      if (o.endpoint) o.endpoint = validateUrl(o.endpoint)
      if (!['off', 'gpt', 'fish', 'cosy'].includes(o.engine))
        return '请选择支持的克隆服务。'
      if (!['auto', 'off', 'low', 'medium', 'high'].includes(o.thinking))
        return '请选择有效的思考模式。'
      if (!['short', 'normal', 'detailed'].includes(o.replyStyle))
        return '请选择有效的回复长度。'
      if (
        !o.model ||
        !(o.maxTokens >= 64 && o.maxTokens <= 8192) ||
        !(o.volume >= 0 && o.volume <= 100) ||
        !(o.rate >= 8000 && o.rate <= 96000)
      )
        return '请检查模型、最大 Token（64–8192）、音量和采样率。'
      const keep = o.base === c.base && !data.forget
      const secret = data.key || (keep ? key() : '')
      if ((o.enabled || method === 'test') && !secret && !local(o))
        return '请为此服务填写 API Key。'
      if (method === 'test') {
        await ai.ask(o, secret, '', new AbortController().signal, 'test')
        return '连接成功'
      }
      if (method === 'save') {
        if (data.key && !safeStorage.isEncryptionAvailable())
          return '系统密钥存储不可用，未保存。'
        save(
          o,
          data.key
            ? safeStorage.encryptString(data.key).toString('base64')
            : keep
              ? cipher
              : '',
        )
        return '已保存'
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'TimeoutError')
        return '连接超时，请检查接口地址与网络。'
      return err instanceof Error &&
        /^(HTTP |请使用|模型返回为空)/.test(err.message)
        ? err.message
        : '连接或保存失败，请检查地址、模型与密钥。'
    }
  })
  if (!smoke)
    globalShortcut.register('CommandOrControl+Shift+N', () => panel('chat'))
  function dispose() {
    if (schedulerTimer) {
      clearInterval(schedulerTimer)
      schedulerTimer = undefined
    }
    job?.abort()
    job = undefined
    voice.stop()
    if (!smoke) globalShortcut.unregisterAll()
    for (const w of [chat, settings]) {
      if (w && !w.isDestroyed()) w.close()
    }
    chat = undefined
    settings = undefined
  }
  return {
    menus,
    state,
    panel,
    dispose,
    syncCloset: (value: Closet) => {
      if (settings && !settings.isDestroyed())
        settings.webContents.send('pet', { kind: 'closet', value })
    },
  }
}
