// Shared by the desktop canvas and wardrobe preview.
function walkFrame(walk: Manifest['states']['walk'], elapsed: number) {
  return walk.frames[
    Math.floor((elapsed / 1000) * (walk.fps || 6.5)) % walk.frames.length
  ]
}
function placement(item: Accessory | undefined, pose: Pose, size: number) {
  const a = item?.anchor
  if (!a || !item?.file || item.hide_in_states?.includes(pose)) return
  return {
    file: item.file,
    x: a.x * size,
    y: a.y * size,
    angle: (a.rotate_deg * Math.PI) / 180,
    side: a.scale * size,
  }
}
function drawAccessory(
  g: CanvasRenderingContext2D,
  img: HTMLImageElement,
  at: NonNullable<ReturnType<typeof placement>>,
) {
  g.save()
  g.translate(at.x, at.y)
  g.rotate(at.angle)
  g.drawImage(img, -at.side / 2, -at.side / 2, at.side, at.side)
  g.restore()
}
function dressedFrame(
  file: string,
  frames: Record<string, string>,
  loaded: (url: string) => boolean,
) {
  const url = frames[file]
  return url && loaded(url) ? url : file
}
