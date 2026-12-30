type Manifest = typeof import('../assets/assets_manifest.json')
type Pose = keyof Manifest['states']
type Dialogue = keyof Manifest['dialogues']
type Area = { x: number; y: number; width: number; height: number }
type Settings = { size: number; roam: boolean; top: boolean; pass: boolean }
type PetEvent =
  | { kind: 'init'; area: Area; config: Manifest; options: Settings }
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
