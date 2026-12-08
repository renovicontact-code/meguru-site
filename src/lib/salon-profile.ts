import type { CSSProperties } from 'react'
import { siteUrl } from '@/lib/site-root'

export const SALON_PROFILE_STORAGE_KEY = 'meguru-salon-profile-v1'
export const SALON_PROFILE_REGISTRATION_KEY = 'meguru-salon-profile-registered-v1'
export const SALON_DISPLAY_NAME_MAX_LENGTH = 24
export const SALON_ROLE_NAME_MAX_LENGTH = 24
export const SALON_ROLE_LIMIT = 8
export const SALON_IMAGE_MAX_BYTES = 512 * 1024

export type SalonRoleStyle = 'solid' | 'gradient' | 'holographic'

export type SalonRole = {
  id: string
  name: string
  style: SalonRoleStyle
  primaryColor: string
  secondaryColor: string
  tertiaryColor: string
  angle: number
  icon: string | null
}

// アバターは、何も選ばなければ「いまのエコー」（すみかのエコーの姿に合わせて変わる）を使う。
// 決まった姿のエコーか、自分で選んだ画像にも変えられる。
export const SALON_AVATAR_PRESETS = [
  { id: 'echo-dragon-smile', label: '笑顔のエコー', src: siteUrl('meguru/assets/avatars/echo-dragon-smile.webp') },
  { id: 'echo-dragon-wings', label: '目覚めたエコー', src: siteUrl('meguru/assets/avatars/echo-dragon-wings.webp') },
  { id: 'echo-dragon-sit', label: '座るエコー', src: siteUrl('meguru/assets/avatars/echo-dragon-sit.webp') },
  { id: 'echo-dragon-rest', label: '眠るエコー', src: siteUrl('meguru/assets/avatars/echo-dragon-rest.webp') },
] as const

export type SalonAvatarPresetId = (typeof SALON_AVATAR_PRESETS)[number]['id']
export type SalonAvatarChoice = 'echo' | 'image' | SalonAvatarPresetId

export type SalonProfile = {
  displayName: string
  avatar: string | null
  avatarChoice: SalonAvatarChoice
  activeRoleId: string | null
  roles: SalonRole[]
}

export const DEFAULT_SALON_PROFILE: SalonProfile = {
  displayName: 'あなた',
  avatar: null,
  avatarChoice: 'echo',
  activeRoleId: null,
  roles: [],
}

const isAvatarPreset = (value: unknown): value is SalonAvatarPresetId => (
  SALON_AVATAR_PRESETS.some((preset) => preset.id === value)
)

/** 表示に使うアバター画像。「いまのエコー」のときは、渡されたエコーの画像を使う。 */
export function salonAvatarSrc(profile: SalonProfile, echoAvatarSrc: string): string {
  if (profile.avatarChoice === 'image' && profile.avatar) return profile.avatar
  const preset = SALON_AVATAR_PRESETS.find((item) => item.id === profile.avatarChoice)
  return preset ? preset.src : echoAvatarSrc
}

export const SALON_ROLE_COLOR_PRESETS = [
  '#e3d794', '#86b89d', '#8eb8dc', '#b3a4c9',
  '#e795ad', '#efc96f', '#df8d5d', '#d9786c',
  '#77c8bd', '#76a9d8', '#a68bd2', '#d9d9d9',
] as const

const normalizeHex = (value: unknown, fallback: string) => (
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback
)

const normalizeImage = (value: unknown): string | null => {
  if (typeof value !== 'string' || value.length > 900_000) return null
  return /^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(value) ? value : null
}

export function createSalonRole(index = 0): SalonRole {
  return {
    id: `role-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: `新しいロール${index ? ` ${index + 1}` : ''}`,
    style: 'solid',
    primaryColor: SALON_ROLE_COLOR_PRESETS[index % SALON_ROLE_COLOR_PRESETS.length],
    secondaryColor: '#86b89d',
    tertiaryColor: '#b3a4c9',
    angle: 110,
    icon: null,
  }
}

export function normalizeSalonProfile(value: unknown): SalonProfile {
  if (!value || typeof value !== 'object') return { ...DEFAULT_SALON_PROFILE }
  const source = value as Partial<SalonProfile>
  const ids = new Set<string>()
  const roles = Array.isArray(source.roles)
    ? source.roles.slice(0, SALON_ROLE_LIMIT).flatMap((candidate, index) => {
      if (!candidate || typeof candidate !== 'object') return []
      const fallback = createSalonRole(index)
      const role = candidate as Partial<SalonRole>
      const requestedId = typeof role.id === 'string' ? role.id.slice(0, 80) : ''
      let id = requestedId || fallback.id
      while (ids.has(id)) id = `${id.slice(0, 70)}-${index}`
      ids.add(id)
      const normalizedRole: SalonRole = {
        id,
        name: typeof role.name === 'string'
          ? role.name.trim().slice(0, SALON_ROLE_NAME_MAX_LENGTH) || '新しいロール'
          : fallback.name,
        style: role.style === 'gradient' || role.style === 'holographic' ? role.style : 'solid',
        primaryColor: normalizeHex(role.primaryColor, fallback.primaryColor),
        secondaryColor: normalizeHex(role.secondaryColor, fallback.secondaryColor),
        tertiaryColor: normalizeHex(role.tertiaryColor, fallback.tertiaryColor),
        angle: typeof role.angle === 'number' && Number.isFinite(role.angle)
          ? Math.max(0, Math.min(360, Math.round(role.angle)))
          : 110,
        icon: normalizeImage(role.icon),
      }
      return [normalizedRole]
    })
    : []
  const requestedActiveRoleId = typeof source.activeRoleId === 'string' ? source.activeRoleId : null
  const avatar = normalizeImage(source.avatar)
  // 以前の保存データ（選び方の記録がない）は、画像があればその画像、なければエコーにする。
  const avatarChoice: SalonAvatarChoice = source.avatarChoice === 'image'
    ? (avatar ? 'image' : 'echo')
    : source.avatarChoice === 'echo' || isAvatarPreset(source.avatarChoice)
      ? source.avatarChoice
      : avatar ? 'image' : 'echo'
  return {
    displayName: typeof source.displayName === 'string'
      ? source.displayName.trim().slice(0, SALON_DISPLAY_NAME_MAX_LENGTH) || 'あなた'
      : 'あなた',
    avatar,
    avatarChoice,
    activeRoleId: roles.some((role) => role.id === requestedActiveRoleId) ? requestedActiveRoleId : null,
    roles,
  }
}

export function loadSalonProfile(): SalonProfile {
  try {
    const saved = localStorage.getItem(SALON_PROFILE_STORAGE_KEY)
    return saved ? normalizeSalonProfile(JSON.parse(saved)) : { ...DEFAULT_SALON_PROFILE }
  } catch {
    return { ...DEFAULT_SALON_PROFILE }
  }
}

export function getActiveSalonRole(profile: SalonProfile): SalonRole | null {
  return profile.roles.find((role) => role.id === profile.activeRoleId) ?? null
}

export function salonRoleGradient(role: SalonRole): string {
  if (role.style === 'holographic') {
    return `linear-gradient(${role.angle}deg, ${role.primaryColor} 0%, ${role.secondaryColor} 20%, #fff8dc 38%, ${role.tertiaryColor} 54%, #d9fbff 70%, ${role.secondaryColor} 84%, ${role.primaryColor} 100%)`
  }
  return `linear-gradient(${role.angle}deg, ${role.primaryColor}, ${role.secondaryColor})`
}

export function salonRoleNameStyle(role: SalonRole): CSSProperties {
  if (role.style === 'solid') return { color: role.primaryColor }
  return { '--salon-name-gradient': salonRoleGradient(role) } as CSSProperties
}

export function readSalonImage(file: File): Promise<string> {
  const acceptedTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
  if (!acceptedTypes.includes(file.type)) {
    return Promise.reject(new Error('PNG・JPEG・WebP・GIF画像を選択してください。'))
  }
  if (file.size > SALON_IMAGE_MAX_BYTES) {
    return Promise.reject(new Error('画像は512KB以下にしてください。'))
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const image = normalizeImage(reader.result)
      if (image) resolve(image)
      else reject(new Error('画像を読み込めませんでした。別の画像をお試しください。'))
    }
    reader.onerror = () => reject(new Error('画像を読み込めませんでした。別の画像をお試しください。'))
    reader.readAsDataURL(file)
  })
}
