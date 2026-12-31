type RawManifest = typeof import('../assets/assets_manifest.json')
type Manifest = Omit<RawManifest, 'states'> & {
  states: Omit<RawManifest['states'], 'walk'> & {
    walk: Omit<RawManifest['states']['walk'], 'fps'> & { fps?: number }
  }
}
type Accessory =
  (typeof import('../assets/wardrobe.json'))['accessories'][number]
type Outfit = { id: string; name: string; frames: Record<string, string> }
type Look = { outfit: string; accessory: string }
type Closet = { look: Look; outfits: Outfit[]; accessories: Accessory[] }
type Pose = keyof Manifest['states']
type Dialogue = keyof Manifest['dialogues']
type Area = { x: number; y: number; width: number; height: number }
type Settings = Look & {
  size: number
  roam: boolean
  autoDress: boolean
  top: boolean
  pass: boolean
}
type PetEvent =
  | { kind: 'state'; state: PublicState }
  | { kind: 'thinking' }
  | { kind: 'answer'; turn: Turn }
  | { kind: 'notice'; text: string }
  | {
      kind: 'init'
      closet: Closet
      zones: Zone[]
      state: PublicState
      area: Area
      config: Manifest
      options: Settings
    }
  | { kind: 'cursor'; x: number; y: number }
  | { kind: 'settings'; options: Settings; closet: Closet }
  | { kind: 'area'; area: Area }
  | {
      kind: 'action'
      name: 'skill' | 'focus' | 'break' | 'stop' | 'wake' | 'auto_dress'
    }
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
  thinking: 'auto' | 'off' | 'low' | 'medium' | 'high'
  replyStyle: 'short' | 'normal' | 'detailed'
  maxTokens: number
  agentTools: boolean
  weatherBrief: boolean
  weatherCity: string
  weatherTime: string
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
