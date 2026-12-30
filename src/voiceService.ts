import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { validateUrl } from './aiService'
export function route(c: Companion, trigger: string) {
  if (!c.voice || !c.volume) return
  if (trigger) return /^[a-z_]+$/.test(trigger) ? 'clip' : undefined
  if (
    c.enabled &&
    ['gpt', 'fish', 'cosy'].includes(c.engine) &&
    c.endpoint.trim() &&
    c.reference.trim() &&
    c.transcript.trim()
  )
    return 'clone'
}
function wav(pcm: Buffer, rate: number) {
  const h = Buffer.alloc(44)
  h.write('RIFF')
  h.writeUInt32LE(pcm.length + 36, 4)
  h.write('WAVEfmt ', 8)
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20)
  h.writeUInt16LE(1, 22)
  h.writeUInt32LE(rate, 24)
  h.writeUInt32LE(rate * 2, 28)
  h.writeUInt16LE(2, 32)
  h.writeUInt16LE(16, 34)
  h.write('data', 36)
  h.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([h, pcm])
}
async function synth(c: Companion, text: string, signal: AbortSignal) {
  const url = validateUrl(c.endpoint)
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  let body: string | FormData
  if (c.engine === 'gpt') {
    body = JSON.stringify({
      text,
      text_lang: 'zh',
      ref_audio_path: c.reference,
      prompt_text: c.transcript,
      prompt_lang: 'zh',
      media_type: 'wav',
    })
  } else {
    const ref = await readFile(c.reference)
    if (
      ref.toString('ascii', 0, 4) !== 'RIFF' ||
      ref.toString('ascii', 8, 12) !== 'WAVE' ||
      ref.length > 12000000
    )
      throw Error()
    if (c.engine === 'fish')
      body = JSON.stringify({
        text,
        format: 'wav',
        references: [{ audio: ref.toString('base64'), text: c.transcript }],
      })
    else {
      delete headers['Content-Type']
      body = new FormData()
      body.set('tts_text', text)
      body.set('prompt_text', c.transcript)
      body.set(
        'prompt_wav',
        new Blob([new Uint8Array(ref)], { type: 'audio/wav' }),
        'sample.wav',
      )
    }
  }
  const r = await fetch(url, {
    method: 'POST',
    headers,
    body,
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    redirect: 'error',
  })
  if (!r.ok || /json|text\//i.test(r.headers.get('content-type') || ''))
    throw Error()
  const bytes = Buffer.from(await r.arrayBuffer())
  if (!bytes.length || bytes.length > 12000000) throw Error()
  return c.engine === 'cosy' && bytes.toString('ascii', 0, 4) !== 'RIFF'
    ? wav(bytes, c.rate)
    : bytes
}
export class VoiceService {
  cache = new Map<string, Buffer>()
  private current?: AbortController
  constructor(private root: string) {}
  stop() {
    this.current?.abort()
  }
  async speak(c: Companion, trigger: string, text: string) {
    this.stop()
    const { signal } = (this.current = new AbortController())
    const tier = route(c, trigger)
    if (!tier) return
    try {
      if (tier === 'clip') {
        const folder = join(this.root, trigger)
        const list = (await readdir(folder, { withFileTypes: true })).filter(
          (f) => f.isFile() && /\.(wav|mp3)$/i.test(f.name),
        )
        if (!list.length) return
        return await readFile(
          join(folder, list[Math.floor(Math.random() * list.length)].name),
          { signal },
        )
      }
      const id = createHash('sha256')
        .update(
          JSON.stringify([
            text,
            c.engine,
            c.endpoint,
            c.reference,
            c.transcript,
            c.rate,
          ]),
        )
        .digest('hex')
      const bytes = this.cache.get(id) || (await synth(c, text, signal))
      if (signal.aborted) return
      if (text.length <= 180) {
        this.cache.delete(id)
        this.cache.set(id, bytes)
        if (this.cache.size > 30)
          this.cache.delete(this.cache.keys().next().value!)
      }
      return bytes
    } catch {
      return
    }
  }
}
