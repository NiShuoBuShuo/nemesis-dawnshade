import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
export const blocked = [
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
  '钥匙串',
  '微信',
  '信息',
  '邮件',
  '银行',
  'KeePass',
  'LastPass',
  'Dashlane',
  '聊天',
  'Telegram',
  'WhatsApp',
  'Signal',
  'Slack',
  '钉钉',
  '飞书',
  'Password',
  '私密浏览',
  'Incognito',
]
export type Front = { app: string; title: string }
export function allowed(front: Front | null, extra: string) {
  if (!front?.app.trim() || !front.title.trim()) return false
  const name = (front.app + ' ' + front.title).normalize('NFKC').toLowerCase()
  return ![...blocked, ...extra.split(/[,，;；\n]/)].some(
    (word) =>
      word.trim() && name.includes(word.trim().normalize('NFKC').toLowerCase()),
  )
}
export async function foreground(): Promise<Front | null> {
  if (process.platform !== 'darwin') return null
  try {
    const { stdout } = await promisify(execFile)(
      '/usr/bin/osascript',
      [
        '-e',
        `tell application "System Events"
 set p to first application process whose frontmost is true
 return (name of p as text) & linefeed & (name of front window of p as text)
 end tell`,
      ],
      { timeout: 3500 },
    )
    const [app, ...lines] = stdout.trim().split('\n')
    if (/^(Electron|奈美西斯·曜影)$/i.test(app)) return null
    return { app, title: lines.join(' ').trim() }
  } catch {
    return null
  }
}
export class PrivacyError extends Error {}
export async function guardedCapture(
  c: Companion,
  read: () => Promise<Front | null>,
  capture: () => Promise<string>,
) {
  if (!c.vision || !c.enabled)
    throw new PrivacyError('请先开启智能模式和手动屏幕感知。')
  const before = await read()
  if (!before?.title || !before.app)
    throw new PrivacyError('无法确认前台窗口。请检查辅助功能和自动化权限。')
  if (!allowed(before, c.blacklist))
    throw new PrivacyError('为保护隐私，当前窗口我不会偷看哦。')
  const data = await capture()
  const after = await read()
  if (
    !after ||
    before.app !== after.app ||
    before.title !== after.title ||
    !allowed(after, c.blacklist)
  )
    throw new PrivacyError('窗口已变化，图片没有发送。')
  return data
}
export async function primaryJPEG() {
  const { screen, desktopCapturer, systemPreferences } =
    require('electron') as typeof import('electron')
  if (process.platform !== 'darwin')
    throw new PrivacyError('屏幕感知目前仅支持 macOS。')
  if (systemPreferences.getMediaAccessStatus('screen') !== 'granted')
    throw new PrivacyError('请在系统设置中允许屏幕录制并重新打开桌宠。')
  const display = screen.getPrimaryDisplay()
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width: 1024, height: 1024 },
  })
  const image = sources.find(
    (s) => s.display_id === String(display.id),
  )?.thumbnail
  if (
    !image ||
    image.isEmpty() ||
    systemPreferences.getMediaAccessStatus('screen') !== 'granted'
  )
    throw new PrivacyError('请授予屏幕录制权限，并确认主屏幕可用。')
  const { width, height } = image.getSize()
  const scale = Math.min(1, 1024 / Math.max(width, height))
  return image
    .resize({
      width: Math.floor(width * scale),
      height: Math.floor(height * scale),
    })
    .toJPEG(70)
    .toString('base64')
}
