async function setupPanel() {
  const pet = window.pet
  const el = (id: string) => document.getElementById(id) as HTMLInputElement
  if (document.forms.length) {
    const box = el('message')
    const submit = (vision: boolean) => {
      const text =
        box.value.trim() || (vision ? '看看我在忙什么，帮我看看这个。' : '')
      if (text) void pet.request('chat', { text, vision })
    }
    document.forms[0].onsubmit = (e) => {
      e.preventDefault()
      submit(false)
    }
    el('prefs').onclick = () => pet.panel('settings')
    window.onkeydown = (e) => {
      if (e.key === 'Escape') pet.panel('close')
    }
    const status: PublicState = await pet.request('status')
    el('eye').disabled = !(status.vision && status.enabled)
    if (el('eye').disabled)
      el('eye').title = '请在伴侣设置中开启智能模式和屏幕感知'
    el('eye').onclick = () => submit(true)
    box.focus()
    return
  }
  void pet.request('closet').then(renderCloset)
  const result = document.querySelector('footer span')!
  const tabs = document.querySelectorAll('nav button')
  tabs.forEach((button, i) =>
    button.addEventListener('click', () => {
      tabs.forEach((b, j) => {
        b.classList.toggle('active', i === j)
        document.querySelectorAll('section')[j].hidden = i !== j
      })
      document.querySelector('main')!.scrollTop = 0
    }),
  )
  ;(tabs[0] as HTMLButtonElement).click()
  const d: PanelData = await pet.request('read')
  for (const [k, v] of Object.entries(d.options)) {
    if (typeof v === 'boolean') el(k).checked = v
    else el(k).value = String(v)
  }
  const bases = [
    'https://api.openai.com/v1',
    'https://api.deepseek.com/v1',
    'https://generativelanguage.googleapis.com/v1beta/openai',
    'http://127.0.0.1:11434/v1',
    '',
  ]
  const provider = document.querySelector<HTMLSelectElement>('#provider')!
  d.profiles.forEach((p, i) => provider.add(new Option(p.label, String(i))))
  provider.selectedIndex = bases.includes(d.options.base)
    ? bases.indexOf(d.options.base)
    : 4
  provider.onchange = () => {
    const i = provider.selectedIndex
    el('base').value = bases[i]
    el('model').value = d.profiles[i].default_model
    el('secret').value = ''
  }
  el('volume').oninput = () => {
    document.querySelector('output')!.value = el('volume').value + '%'
  }
  el('volume').dispatchEvent(new Event('input'))
  if (d.hasKey) el('secret').placeholder = '已加密保存，留空沿用'
  el('blocked').textContent = d.blocked.join(' · ')
  el('notes').textContent = d.notes.join('\n') || '还没有笔记'
  el('history').textContent = d.history.join('\n\n') || '暂无对话'
  el('clear').onclick = async () => {
    await pet.request('clear')
    el('notes').textContent = el('history').textContent = '已清空'
  }
  for (const method of ['save', 'test'])
    el(method).onclick = async () => {
      const options = Object.fromEntries(
        Object.entries(d.options).map(([k, v]) => [
          k,
          typeof v === 'boolean'
            ? el(k).checked
            : typeof v === 'number'
              ? Number(el(k).value)
              : el(k).value.trim(),
        ]),
      )
      result.textContent = '处理中…'
      const message = await pet.request(method, {
        options,
        key: el('secret').value.trim(),
        forget: el('forget').checked,
      })
      result.textContent = message
      if (message === '已保存') {
        el('secret').value = ''
        el('forget').checked = false
        el('secret').placeholder = '留空沿用已保存的密钥'
      }
    }
}
void setupPanel()
window.pet.listen((event: any) => {
  if (event.kind === 'closet') void renderCloset(event.value)
  if (event.kind === 'state') {
    for (const k of ['volume', 'debug', 'voice', 'enabled']) {
      const input = document.getElementById(k) as HTMLInputElement
      if (!input) continue
      if (k === 'volume') {
        input.value = event.state.volume
        input.dispatchEvent(new Event('input'))
      } else input.checked = event.state[k]
    }
  }
  if (event.kind === 'volume')
    document.querySelectorAll<HTMLButtonElement>('nav button')[1]?.click()
})
let previewGeneration = 0
async function renderCloset(value: Closet) {
  const generation = ++previewGeneration
  const canvas = document.querySelector<HTMLCanvasElement>('#wardrobe canvas')!
  const g = canvas.getContext('2d')!
  const base = '../assets/sprites/idle_open.png'
  const { look, outfits, accessories } = value
  const outfit = outfits.find((o) => o.id === look.outfit)
  const button = (key: keyof Look, id: string, name: string, icon?: string) => {
    const b = document.createElement('button')
    b.setAttribute('aria-pressed', String(look[key] === id))
    if (icon) {
      const img = new Image()
      img.src = icon
      img.alt = ''
      b.append(img)
    }
    b.append(name)
    b.onclick = () => void window.pet.request('dress', { [key]: id })
    return b
  }
  document
    .querySelector('#accessories')!
    .replaceChildren(
      ...accessories.map((a) =>
        button(
          'accessory',
          a.id,
          a.name_cn,
          a.file ? '../assets/' + a.file : base,
        ),
      ),
    )
  document
    .querySelector('#outfits')!
    .replaceChildren(
      ...outfits.map((o) =>
        button(
          'outfit',
          o.id,
          o.name,
          o.frames['sprites/idle_open.png'] || base,
        ),
      ),
    )
  const at = placement(
    accessories.find((a) => a.id === look.accessory),
    'idle',
    512,
  )
  const sprite = new Image()
  sprite.src = outfit?.frames['sprites/idle_open.png'] || base
  try {
    await sprite.decode()
  } catch {
    sprite.src = base
    await sprite.decode()
  }
  const accessory = new Image()
  if (at) {
    accessory.src = '../assets/' + at.file
    await accessory.decode().catch(() => {})
  }
  if (generation !== previewGeneration) return
  g.clearRect(0, 0, 512, 512)
  g.drawImage(sprite, 0, 0, 512, 512)
  if (at && accessory.naturalWidth) drawAccessory(g, accessory, at)
}
