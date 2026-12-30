export function sameRect(a: Area | undefined, b: Area) {
  return (
    !!a &&
    a.x === b.x &&
    a.y === b.y &&
    a.width === b.width &&
    a.height === b.height
  )
}
// undefined means no display update; null means only the work area changed.
export function layout(
  previous: Area | undefined,
  next: Area,
  read: () => Area,
) {
  if (sameRect(previous, next)) return undefined
  const current = read()
  const width = Math.min(680, next.width),
    height = Math.min(460, next.height)
  const right = next.x + next.width - width,
    bottom = next.y + next.height - height
  const rect = {
    width,
    height,
    x: previous ? Math.min(right, Math.max(next.x, current.x)) : right,
    y: previous ? Math.min(bottom, Math.max(next.y, current.y)) : bottom,
  }
  return sameRect(current, rect) ? null : rect
}
