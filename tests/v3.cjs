const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { runInNewContext } = require('node:vm')
const { zones } = require('../assets/hitboxes.json')
const { locate, Streak } = runInNewContext(
  fs.readFileSync('dist/hitbox.js', 'utf8') + '\n;({locate,Streak})',
)
const {
  AIService,
  Cooldown,
  parseTurn,
  defaults,
  validateUrl,
} = require('../dist/aiService')
const { allowed, guardedCapture } = require('../dist/screenContext')
const { VoiceService, route } = require('../dist/voiceService')
const temp = (t) => {
  const folder = fs.mkdtempSync(
    path.join(require('node:os').tmpdir(), 'dawnshade-'),
  )
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }))
  return folder
}
test('九个热区实测坐标、透明边界、左右镜像与遮盖优先级', () => {
  assert.equal(zones.length, 9)
  for (const z of zones) {
    const { x, y, w, h } = z.rect
    const u = z.id === 'parasol' ? 0.25 : x + w / 2,
      v = y + h / 2
    assert.equal(locate(zones, u, v, 20), undefined)
    assert.equal(locate(zones, u, v, 21).id, z.id)
    assert.equal(locate(zones, 1 - u, v, 255, true).id, z.id)
  }
  assert.equal(locate([...zones].reverse(), 0.51, 0.35, 255).id, 'face')
  assert.equal(locate(zones, 0.2, 0.8, 255), undefined)
})
test('同部位 10 秒滑动窗口，换区或点击空白重置', () => {
  const s = new Streak()
  const face = zones[0],
    bow = zones.find((z) => z.id === 'chest')
  assert.equal(s.touch(face, 0).action, 'poke_face')
  s.touch(face, 4900)
  assert.equal(s.touch(face, 10000).action, 'shy_pout')
  assert.equal(s.touch(face, 14901).count, 2)
  assert.equal(s.touch(bow, 14902).count, 1)
  s.touch(bow, 15000)
  assert.equal(s.touch(bow, 15200).action, 'skill_canopy')
  s.touch(undefined, 15201)
  assert.equal(s.touch(bow, 15300).count, 1)
})
test('标题保护覆盖内置项、自定义词和未知上下文', () => {
  for (const word of [
    '1Password',
    'Keychain',
    'Bitwarden',
    'WeChat',
    'Messages',
    'Mail',
    'Bank',
    'Alipay',
    '支付',
    '密码',
    'Settings',
    '系统设置',
    '私有仓库',
    'secret',
  ]) {
    for (const f of [
      { app: word, title: 'a' },
      { app: 'Safari', title: 'page ' + word },
    ])
      assert.equal(allowed(f, '私有仓库，SECRET'), false)
  }
  assert.equal(allowed(null, ''), false)
  assert.equal(allowed({ app: 'Safari', title: '' }, ''), false)
  assert.equal(allowed({ app: 'Code', title: 'pet.ts' }, ''), true)
})
test('关闭、黑名单、权限未知均不调用截图，切换前台丢弃图片', async () => {
  const c = { ...defaults, enabled: true, vision: true }
  const safe = { app: 'Code', title: 'test.js' }
  let calls = 0
  const grab = async () => {
    calls++
    return 'fake'
  }
  await assert.rejects(guardedCapture(defaults, async () => safe, grab))
  await assert.rejects(guardedCapture(c, async () => null, grab))
  await assert.rejects(
    guardedCapture(c, async () => ({ ...safe, title: '密码' }), grab),
  )
  assert.equal(calls, 0)
  const windows = [safe, { ...safe, title: 'other' }]
  await assert.rejects(guardedCapture(c, async () => windows.shift(), grab))
  assert.equal(await guardedCapture(c, async () => safe, grab), 'fake')
})
const clone = {
  ...defaults,
  enabled: true,
  voice: true,
  engine: 'gpt',
  reference: '/ref.wav',
  transcript: '测试',
  endpoint: 'http://localhost:9880/tts',
}
test('默认静音，固定互动缺少切片绝不访问克隆或其他服务', async (t) => {
  const root = temp(t),
    v = new VoiceService(root)
  const fetch = t.mock.method(global, 'fetch', async () => {
    throw Error()
  })
  assert.equal(route(defaults, 'face'), undefined)
  for (const change of [
    { volume: 0 },
    { voice: false },
    { enabled: false },
    { engine: 'off' },
    { endpoint: '' },
    { reference: '' },
    { transcript: '' },
  ])
    assert.equal(await v.speak({ ...clone, ...change }, '', '测试'), undefined)
  assert.equal(await v.speak(clone, 'face', '测试'), undefined)
  assert.equal(await v.speak(clone, '../test', '测试'), undefined)
  fs.mkdirSync(path.join(root, 'face'))
  fs.writeFileSync(path.join(root, 'face', 'clip.mp3'), 'fixture')
  assert.equal((await v.speak(clone, 'face', '测试')).toString(), 'fixture')
  assert.equal(fetch.mock.callCount(), 0)
})
test('离线或超时直接静默，没有第二个请求', async (t) => {
  const v = new VoiceService(temp(t))
  const fetch = t.mock.method(global, 'fetch', async () => {
    throw new DOMException('timeout', 'TimeoutError')
  })
  assert.equal(await v.speak(clone, '', '你好'), undefined)
  assert.equal(fetch.mock.callCount(), 1)
  assert.equal(fetch.mock.calls[0].arguments[0], clone.endpoint)
})
test('克隆中断、缓存命中、30 条上限', async (t) => {
  const v = new VoiceService(temp(t))
  const fetch = t.mock.method(global, 'fetch', async (_, req) => {
    if (JSON.parse(req.body).text === 'old')
      return new Promise((_, reject) =>
        req.signal.addEventListener('abort', () => reject(Error())),
      )
    return new Response(Buffer.from('RIFF'))
  })
  const old = v.speak(clone, '', 'old')
  await v.speak(clone, '', 'new')
  assert.equal(await old, undefined)
  await v.speak(clone, '', 'new')
  assert.equal(fetch.mock.callCount(), 2)
  for (let i = 0; i < 31; i++) await v.speak(clone, '', String(i))
  assert.equal(v.cache.size, 30)
})
test('结构化回复、枚举、指令范围与冷却', () => {
  const turn = parseTurn(
    '```json\n{"reply":"好","action":"oops","command":"start_focus:30"}\n```',
  )
  assert.equal(turn.action, 'idle')
  assert.equal(turn.command, 'start_focus:30')
  assert.equal(parseTurn('纯文本').reply, '纯文本')
  assert.equal(parseTurn('{"command":"start_focus:999"}').command, 'none')
  assert.throws(() => validateUrl('http://example.com'))
  const cd = new Cooldown()
  assert.ok(
    cd.take('auto', 0) && !cd.take('auto', 599999) && cd.take('auto', 600000),
  )
  assert.ok(
    cd.take('head', 0) &&
      cd.take('face', 0) &&
      !cd.take('head', 19999) &&
      cd.take('head', 20000),
  )
})
test('对话历史与笔记上限，视觉不进入历史、不执行指令', async (t) => {
  const file = path.join(temp(t), 'notes')
  const ai = new AIService(file)
  let n = 0
  t.mock.method(global, 'fetch', async () =>
    Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              reply: '好',
              command: 'stop_focus',
              memory_note: String(++n),
            }),
          },
        },
      ],
    }),
  )
  const signal = new AbortController().signal
  for (let i = 0; i < 14; i++)
    await ai.ask(defaults, '', 'test', signal, 'chat')
  assert.equal(ai.notes.length, 8)
  assert.equal(ai.history.length, 24)
  const turn = await ai.ask(
    defaults,
    '',
    'private',
    signal,
    'vision',
    '',
    'FAKE',
  )
  assert.equal(turn.command, 'none')
  assert.equal(ai.notes.at(-1), '14')
  assert.ok(!JSON.stringify(ai.history).includes('private'))
  ai.clear()
  assert.equal(fs.readFileSync(file, 'utf8'), '[]')
})
test('Fish Speech 和 CosyVoice 请求格式与 PCM 封装', async (t) => {
  const dir = temp(t),
    v = new VoiceService(dir),
    reference = path.join(dir, 'ref.wav')
  fs.writeFileSync(reference, 'RIFF0000WAVE')
  const fetch = t.mock.method(
    global,
    'fetch',
    async () => new Response(new Uint8Array(8)),
  )
  await v.speak({ ...clone, engine: 'fish', reference }, '', 'hello')
  const body = JSON.parse(fetch.mock.calls[0].arguments[1].body)
  assert.equal(body.references[0].text, clone.transcript)
  const result = await v.speak(
    { ...clone, engine: 'cosy', reference },
    '',
    'hello',
  )
  const form = fetch.mock.calls[1].arguments[1].body
  assert.equal(form.get('tts_text'), 'hello')
  assert.equal(form.get('prompt_wav').name, 'sample.wav')
  assert.equal(result.toString('ascii', 0, 4), 'RIFF')
})
test('思考模式参数下发、DeepSeek官方thinking协议、不兼容降级与 think 标签过滤', async (t) => {
  const ai = new AIService(path.join(temp(t), 'notes'))
  const bodies = []
  t.mock.method(global, 'fetch', async (_, req) => {
    const body = JSON.parse(req.body)
    bodies.push(body)
    if (bodies.length === 1) {
      return new Response(
        JSON.stringify({
          error: { message: 'Unknown parameter: reasoning_effort' },
        }),
        { status: 400 },
      )
    }
    return Response.json({
      choices: [
        {
          message: {
            content:
              '<think>先想一下怎么回复</think>{"reply":"' +
              'A'.repeat(240) +
              '","action":"happy"}',
          },
        },
      ],
    })
  })
  // 1) OpenAI-compatible reasoning_effort + fallback
  const turn = await ai.ask(
    {
      ...defaults,
      base: 'https://api.openai.com/v1',
      thinking: 'off',
      replyStyle: 'normal',
      maxTokens: 2048,
    },
    'k',
    'hi',
    new AbortController().signal,
    'chat',
  )
  assert.equal(bodies.length, 2)
  assert.equal(bodies[0].reasoning_effort, 'none')
  assert.equal(bodies[0].max_tokens, 2048)
  assert.equal(bodies[1].reasoning_effort, undefined)
  assert.equal(turn.action, 'happy')
  assert.equal(turn.reply.length, 240)

  // 2) DeepSeek official API thinking: disabled & enabled + effort
  await ai.ask(
    { ...defaults, thinking: 'off' },
    'k',
    'ping',
    new AbortController().signal,
    'chat',
  )
  assert.deepEqual(bodies[2].thinking, { type: 'disabled' })
  assert.equal(bodies[2].reasoning_effort, undefined)

  await ai.ask(
    { ...defaults, thinking: 'high', maxTokens: 4096 },
    'k',
    'ping2',
    new AbortController().signal,
    'chat',
  )
  assert.deepEqual(bodies[3].thinking, { type: 'enabled' })
  assert.equal(bodies[3].reasoning_effort, 'high')
  assert.equal(bodies[3].max_tokens, 4096)
})
test('迷你小管家 ToolRegistry、提醒调度与两步工具调用循环', async (t) => {
  const {
    ToolRegistry,
    ReminderManager,
    formatLocalWeatherBubble,
  } = require('../dist/miniAgent')
  const rm = new ReminderManager(path.join(temp(t), 'reminders.json'))
  const item = rm.add(10, '喝水', 1000)
  assert.equal(rm.popDue(5000).length, 0)
  assert.equal(rm.popDue(item.dueAt).length, 1)
  assert.match(
    formatLocalWeatherBubble({
      city: '大阪',
      country: '日本',
      tempC: 11,
      feelsLikeC: 10,
      condition: '小雨',
      isRainy: true,
      minC: 8,
      maxC: 14,
      rainProb: 75,
      windKmh: 12,
    }),
    /带.*伞/,
  )
  const reg = new ToolRegistry()
  reg.register({
    name: 'mock_weather',
    description: 'mock',
    parameters: { type: 'object', properties: { city: { type: 'string' } } },
    execute: async (args) => `${args.city} 晴 18°C`,
  })
  const ai = new AIService(path.join(temp(t), 'notes'))
  let step = 0
  t.mock.method(global, 'fetch', async (_, req) => {
    const body = JSON.parse(req.body)
    step++
    if (step === 1) {
      assert.equal(body.tools[0].function.name, 'mock_weather')
      return Response.json({
        choices: [
          {
            message: {
              content: '',
              tool_calls: [
                {
                  id: 'call_1',
                  type: 'function',
                  function: {
                    name: 'mock_weather',
                    arguments: '{"city":"大阪"}',
                  },
                },
              ],
            },
          },
        ],
      })
    }
    const toolMsg = body.messages.find((m) => m.role === 'tool')
    assert.equal(toolMsg.content, '大阪 晴 18°C')
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              reply: '大阪现在晴朗 18°C 哦。',
              action: 'happy',
            }),
          },
        },
      ],
    })
  })
  const turn = await ai.ask(
    { ...defaults, agentTools: true },
    'k',
    '大阪天气怎么样',
    new AbortController().signal,
    'chat',
    '',
    '',
    reg,
  )
  assert.equal(step, 2)
  assert.equal(turn.reply, '大阪现在晴朗 18°C 哦。')
  assert.equal(turn.action, 'happy')
})
