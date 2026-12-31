import { readFileSync, writeFileSync } from 'node:fs'

export interface AgentTool {
  name: string
  description: string
  parameters: Record<string, any>
  execute: (args: Record<string, any>, signal: AbortSignal) => Promise<string>
}

export interface ReminderItem {
  id: string
  dueAt: number
  message: string
}

export interface WeatherInfo {
  city: string
  country: string
  tempC: number
  feelsLikeC: number
  condition: string
  isRainy: boolean
  minC: number
  maxC: number
  rainProb: number
  windKmh: number
}

const WMO_CN: Record<number, { text: string; rainy: boolean }> = {
  0: { text: '晴朗', rainy: false },
  1: { text: '大部晴朗', rainy: false },
  2: { text: '多云', rainy: false },
  3: { text: '阴天', rainy: false },
  45: { text: '有雾', rainy: false },
  48: { text: '冻雾', rainy: false },
  51: { text: '毛毛雨', rainy: true },
  53: { text: '小毛毛雨', rainy: true },
  55: { text: '浓毛毛雨', rainy: true },
  61: { text: '小雨', rainy: true },
  63: { text: '中雨', rainy: true },
  65: { text: '大雨', rainy: true },
  66: { text: '冻雨', rainy: true },
  67: { text: '强冻雨', rainy: true },
  71: { text: '小雪', rainy: false },
  73: { text: '中雪', rainy: false },
  75: { text: '大雪', rainy: false },
  77: { text: '雪粒', rainy: false },
  80: { text: '小阵雨', rainy: true },
  81: { text: '阵雨', rainy: true },
  82: { text: '强阵雨', rainy: true },
  85: { text: '小阵雪', rainy: false },
  86: { text: '强阵雪', rainy: false },
  95: { text: '雷阵雨', rainy: true },
  96: { text: '雷阵雨伴小冰雹', rainy: true },
  99: { text: '强雷阵雨伴冰雹', rainy: true },
}

export function describeWmoCode(code: number): { text: string; rainy: boolean } {
  return WMO_CN[code] ?? { text: '多云', rainy: false }
}

export async function fetchWeather(
  city: string,
  signal?: AbortSignal,
): Promise<WeatherInfo> {
  const query = (city || '大阪').trim()
  const s = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(8000)])
    : AbortSignal.timeout(8000)
  const geoRes = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=zh&format=json`,
    { signal: s },
  )
  if (!geoRes.ok) throw Error(`天气地理查询失败 (HTTP ${geoRes.status})`)
  const geoData: any = await geoRes.json()
  const hit = geoData?.results?.[0]
  if (!hit) throw Error(`没找到城市「${query}」的天气坐标`)

  const wxRes = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${hit.latitude}&longitude=${hit.longitude}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=2`,
    { signal: s },
  )
  if (!wxRes.ok) throw Error(`天气数据获取失败 (HTTP ${wxRes.status})`)
  const wx: any = await wxRes.json()
  const cur = wx.current || {}
  const daily = wx.daily || {}
  const wmo = describeWmoCode(Number(cur.weather_code ?? 0))
  return {
    city: hit.name || query,
    country: hit.country || '',
    tempC: Math.round(Number(cur.temperature_2m ?? 0)),
    feelsLikeC: Math.round(Number(cur.apparent_temperature ?? cur.temperature_2m ?? 0)),
    condition: wmo.text,
    isRainy: wmo.rainy || Number(daily.precipitation_probability_max?.[0] ?? 0) >= 55,
    minC: Math.round(Number(daily.temperature_2m_min?.[0] ?? 0)),
    maxC: Math.round(Number(daily.temperature_2m_max?.[0] ?? 0)),
    rainProb: Math.round(Number(daily.precipitation_probability_max?.[0] ?? 0)),
    windKmh: Math.round(Number(cur.wind_speed_10m ?? 0)),
  }
}

export function formatLocalWeatherBubble(w: WeatherInfo): string {
  const rainHint = w.isRainy
    ? '，今天容易下雨，出门记得带上伞哦。'
    : w.tempC <= 8
      ? '，天气偏凉，记得多穿一件外套哦。'
      : w.tempC >= 30
        ? '，外面有点热，注意防晒补水哦。'
        : '，祝你今天心情舒畅。'
  return `${w.city}现在${w.condition} ${w.tempC}°C（今天 ${w.minC}~${w.maxC}°C，降雨概率 ${w.rainProb}%）${rainHint}`
}

async function quickWebLookup(
  query: string,
  signal: AbortSignal,
): Promise<string> {
  const q = query.trim()
  if (!q) return '查询词为空。'
  const s = AbortSignal.any([signal, AbortSignal.timeout(8000)])

  // Quick FX lookup if query asks about exchange rate
  const fxMatch = q.match(
    /\b(USD|JPY|CNY|EUR|GBP|HKD|KRW|TWD)\b.*\b(USD|JPY|CNY|EUR|GBP|HKD|KRW|TWD)\b/i,
  )
  if (fxMatch || /汇率|兑换|换算/.test(q)) {
    const base = (fxMatch?.[1] || (/日元|JPY/i.test(q) ? 'JPY' : 'USD')).toUpperCase()
    const target = (fxMatch?.[2] || (/人民币|CNY/i.test(q) ? 'CNY' : 'CNY')).toUpperCase()
    try {
      const res = await fetch(`https://open.er-api.com/v6/latest/${base}`, { signal: s })
      if (res.ok) {
        const data: any = await res.json()
        const rate = data?.rates?.[target]
        if (typeof rate === 'number') {
          const per100 = base === 'JPY' ? `（100 ${base} ≈ ${(rate * 100).toFixed(2)} ${target}）` : ''
          return `实时参考汇率：1 ${base} ≈ ${rate.toFixed(4)} ${target}${per100}（数据更新于 ${data.time_last_update_utc || '今日'}）。`
        }
      }
    } catch {}
  }

  // Try DuckDuckGo Instant Answer + Chinese Wikipedia summary in parallel
  const [ddg, wiki] = await Promise.allSettled([
    fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`,
      { signal: s },
    ).then((r) => (r.ok ? r.json() : null)),
    fetch(
      `https://zh.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(q)}`,
      { signal: s, headers: { 'User-Agent': 'NemesisDawnshadePet/1.0' } },
    ).then((r) => (r.ok ? r.json() : null)),
  ])

  const parts: string[] = []
  if (ddg.status === 'fulfilled' && ddg.value) {
    const d: any = ddg.value
    if (d.Answer) parts.push(`速答：${d.Answer}`)
    if (d.AbstractText) parts.push(`摘要：${d.AbstractText}`)
    else if (Array.isArray(d.RelatedTopics)) {
      const snippets = d.RelatedTopics.filter((x: any) => typeof x?.Text === 'string')
        .slice(0, 3)
        .map((x: any) => x.Text)
      if (snippets.length) parts.push(`相关：${snippets.join('；')}`)
    }
  }
  if (wiki.status === 'fulfilled' && wiki.value?.extract) {
    parts.push(`维基百科（${wiki.value.title || q}）：${wiki.value.extract}`)
  }

  if (!parts.length) {
    return `未找到关于「${q}」的直接速查摘要，请结合已有常识简短回答，并诚实说明未查到实时条目。`
  }
  return parts.join('\n').slice(0, 700)
}

export class ReminderManager {
  items: ReminderItem[] = []
  constructor(private file: string) {
    if (!file) return
    try {
      const raw = JSON.parse(readFileSync(file, 'utf8'))
      if (Array.isArray(raw)) {
        const now = Date.now()
        this.items = raw
          .filter(
            (x) =>
              x &&
              typeof x.id === 'string' &&
              typeof x.dueAt === 'number' &&
              typeof x.message === 'string' &&
              x.dueAt > now - 60000,
          )
          .slice(0, 20)
      }
    } catch {}
  }
  private save() {
    if (this.file) {
      try {
        writeFileSync(this.file, JSON.stringify(this.items), { mode: 0o600 })
      } catch {}
    }
  }
  add(minutes: number, message: string, now = Date.now()): ReminderItem {
    const clamped = Math.min(24 * 60, Math.max(0.5, minutes))
    const item: ReminderItem = {
      id: String(now) + '-' + Math.random().toString(36).slice(2, 6),
      dueAt: Math.round(now + clamped * 60000),
      message: message.trim().slice(0, 80) || '时间到啦！',
    }
    this.items.push(item)
    this.items = this.items.sort((a, b) => a.dueAt - b.dueAt).slice(0, 20)
    this.save()
    return item
  }
  popDue(now = Date.now()): ReminderItem[] {
    const due = this.items.filter((x) => x.dueAt <= now)
    if (due.length) {
      this.items = this.items.filter((x) => x.dueAt > now)
      this.save()
    }
    return due
  }
  list(now = Date.now()): string {
    const active = this.items.filter((x) => x.dueAt > now)
    if (!active.length) return '当前没有待触发的提醒。'
    return active
      .map((x) => {
        const mins = Math.max(1, Math.round((x.dueAt - now) / 60000))
        const timeStr = new Date(x.dueAt).toLocaleTimeString('zh-CN', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        })
        return `- ${timeStr}（约 ${mins} 分钟后）：${x.message}`
      })
      .join('\n')
  }
}

export class ToolRegistry {
  private tools = new Map<string, AgentTool>()
  register(tool: AgentTool) {
    this.tools.set(tool.name, tool)
    return this
  }
  hasTools() {
    return this.tools.size > 0
  }
  schemas() {
    return [...this.tools.values()].map((t) => ({
      type: 'function' as const,
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters,
      },
    }))
  }
  async run(
    name: string,
    rawArgs: string | Record<string, any>,
    signal: AbortSignal,
  ): Promise<string> {
    const tool = this.tools.get(name)
    if (!tool) return `未知工具：${name}`
    let args: Record<string, any> = {}
    if (typeof rawArgs === 'string') {
      try {
        args = rawArgs.trim() ? JSON.parse(rawArgs) : {}
      } catch {
        return `工具参数 JSON 解析失败。`
      }
    } else if (rawArgs && typeof rawArgs === 'object') {
      args = rawArgs
    }
    try {
      const out = await tool.execute(args, signal)
      return String(out || '完成').slice(0, 900)
    } catch (err) {
      return `工具执行失败：${err instanceof Error ? err.message : String(err)}`
    }
  }
}

export function createPetTools(opts: {
  getDefaultCity: () => string
  reminders: ReminderManager
}): ToolRegistry {
  const reg = new ToolRegistry()
  reg.register({
    name: 'get_datetime',
    description: '获取用户本机当前的准确日期、星期与时间。',
    parameters: { type: 'object', properties: {} },
    execute: async () => {
      const now = new Date()
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'local'
      const formatted = now.toLocaleString('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        weekday: 'long',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
      return `当前本机时间：${formatted}（时区：${tz}）`
    },
  })
  reg.register({
    name: 'get_weather',
    description: '查询指定城市的实时天气、温度区间和降雨概率。未指定城市时默认查用户设置的城市。',
    parameters: {
      type: 'object',
      properties: {
        city: {
          type: 'string',
          description: '城市名称，例如 大阪、东京、北京、上海。留空则使用默认城市。',
        },
      },
    },
    execute: async (args, signal) => {
      const city =
        typeof args.city === 'string' && args.city.trim()
          ? args.city.trim()
          : opts.getDefaultCity()
      const w = await fetchWeather(city, signal)
      return `城市：${w.city}${w.country ? `（${w.country}）` : ''}；当前：${w.condition} ${w.tempC}°C（体感 ${w.feelsLikeC}°C，风速 ${w.windKmh} km/h）；今日区间：${w.minC}~${w.maxC}°C；降雨概率：${w.rainProb}%${w.isRainy ? '（较可能降雨，建议带伞）' : ''}`
    },
  })
  reg.register({
    name: 'web_search',
    description: '轻量联网速查：用于查询百科词条、汇率换算、常识或简短公开信息。',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '简洁的查询关键词' },
      },
      required: ['query'],
    },
    execute: async (args, signal) =>
      quickWebLookup(String(args.query || ''), signal),
  })
  reg.register({
    name: 'set_reminder',
    description: '为用户设置一个轻量定时提醒，到时间后桌宠会主动弹出气泡提醒。',
    parameters: {
      type: 'object',
      properties: {
        minutes: {
          type: 'number',
          description: '多少分钟后提醒（0.5 到 1440 之间）',
        },
        message: { type: 'string', description: '提醒内容，简洁明了' },
      },
      required: ['minutes', 'message'],
    },
    execute: async (args) => {
      const mins = Number(args.minutes)
      if (!Number.isFinite(mins) || mins <= 0) return '提醒时间必须是大于 0 的数字。'
      const item = opts.reminders.add(mins, String(args.message || '时间到啦！'))
      const t = new Date(item.dueAt).toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
      return `已设置提醒：将在 ${t}（约 ${Math.round(mins * 10) / 10} 分钟后）提醒「${item.message}」。`
    },
  })
  reg.register({
    name: 'list_reminders',
    description: '查看当前尚未触发的定时提醒列表。',
    parameters: { type: 'object', properties: {} },
    execute: async () => opts.reminders.list(),
  })
  return reg
}
