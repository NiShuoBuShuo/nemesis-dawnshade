import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
const assets = join(__dirname, '../assets')
export const wardrobe: typeof import('../assets/wardrobe.json') = JSON.parse(
  readFileSync(join(assets, 'wardrobe.json'), 'utf8'),
)
function entries(path: string) {
  try {
    return readdirSync(path, { withFileTypes: true })
  } catch {
    return []
  }
}
export function scanOutfits(
  roots: string[],
  manifest: Manifest,
  valid: (path: string) => boolean,
) {
  const names = new Set(Object.values(manifest.states).flatMap((s) => s.frames))
  const items = new Map<string, Outfit>()
  const labels = [...wardrobe.outfits, ...wardrobe.planned_outfit_slots]
  const initial = labels.find((o) => o.id === wardrobe.default_outfit)!
  items.set(initial.id, { id: initial.id, name: initial.name_cn, frames: {} })
  for (const root of roots)
    for (const dir of entries(root)) {
      const id = dir.name
      if (!dir.isDirectory() || id === initial.id || id.startsWith('.'))
        continue
      const folder = join(root, id, 'sprites')
      const frames: Record<string, string> = {}
      for (const f of entries(folder)) {
        const key = 'sprites/' + f.name
        if (!f.isFile() || !names.has(key)) continue
        try {
          const path = join(folder, f.name)
          if (!valid(path)) continue
          frames[key] =
            pathToFileURL(path).href + '?v=' + statSync(path).mtimeMs
        } catch {
          /* A frame may disappear during installation. */
        }
      }
      if (Object.keys(frames).length)
        items.set(id, {
          id,
          name: labels.find((o) => o.id === id)?.name_cn || id,
          frames,
        })
    }
  return [...items.values()]
}
export function selection(outfits: Outfit[], value: Partial<Look>): Look {
  return {
    outfit:
      outfits.find((o) => o.id === value.outfit)?.id ?? wardrobe.default_outfit,
    accessory:
      wardrobe.accessories.find((a) => a.id === value.accessory)?.id ??
      wardrobe.default_accessory,
  }
}
