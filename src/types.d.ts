type Manifest = typeof import('../assets/assets_manifest.json')
type Pose = keyof Manifest['states']
type Dialogue = keyof Manifest['dialogues']
type Area = { x: number; y: number; width: number; height: number }
type Settings = { size: number; roam: boolean; top: boolean; pass: boolean }
type PetEvent =
  | { kind: 'state'; state: PublicState }
  | { kind: 'thinking' }
  | { kind: 'answer'; turn: Turn }
  | { kind: 'notice'; text: string }
  | {
      kind: 'init'
      zones: Zone[]
      state: PublicState
      area: Area
      config: Manifest
      options: Settings
    }
  | { kind: 'cursor'; x: number; y: number }
  | { kind: 'settings'; options: Settings }
  | { kind: 'area'; area: Area }
  | { kind: 'action'; name: 'skill' | 'focus' | 'break' | 'stop' | 'wake' }
interface PetAPI {
  listen(callback: (event: PetEvent) => void): void
  move(x: number, y: number): void
  hit(active: boolean): void
  menu(): void
  ready(): void
}
interface Window {
  pet: PetAPI
}
type Zone = (typeof import('../assets/hitboxes.json'))['zones'][number]
type Companion = {
  enabled: boolean
  debug: boolean
  voice: boolean
  volume: number
  title: boolean
  vision: boolean
  blacklist: string
  base: string
  model: string
  engine: string
  endpoint: string
  reference: string
  transcript: string
  rate: number
}
type PublicState = Pick<
  Companion,
  'enabled' | 'debug' | 'voice' | 'volume' | 'vision'
>
type Turn = {
  reply: string
  action: Pose
  vfx: string
  particles: string
  command: string
  memory_note: string
  mood_delta: number
}
type PanelData = {
  options: Companion
  hasKey: boolean
  notes: string[]
  history: string[]
  profiles: (typeof import('../assets/ai_persona_config.json'))['provider_defaults']['preset_profiles']
  blocked: string[]
}
interface PetAPI {
  panel(name: 'chat' | 'settings' | 'close'): void
  request(method: string, data?: unknown): Promise<any>
}
