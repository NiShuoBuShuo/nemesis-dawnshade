// The canvas inverse already removes mirroring. Raw display coordinates may also
// be supplied by callers that have not inverted a transform.
function locate(
  zones: Zone[],
  nx: number,
  ny: number,
  alpha: number,
  leftFacing = false,
) {
  if (!(alpha > 20)) return
  if (leftFacing) nx = 1 - nx
  let best: Zone | undefined
  for (const z of zones) {
    const { x, y, w, h } = z.rect
    if (
      nx >= x &&
      nx <= x + w &&
      ny >= y &&
      ny <= y + h &&
      (!best || z.priority > best.priority)
    )
      best = z
  }
  return best
}
class Streak {
  id = ''
  times: number[] = []
  touch(zone: Zone | undefined, now: number) {
    if (!zone || this.id !== zone.id) this.times = []
    this.id = zone?.id || ''
    if (!zone) return
    this.times = this.times.filter((t) => now - t <= 10000)
    this.times.push(now)
    const count = this.times.length
    return {
      count,
      action: (count >= zone.streak_threshold
        ? zone.streak_action
        : zone.default_action) as Pose,
    }
  }
}
