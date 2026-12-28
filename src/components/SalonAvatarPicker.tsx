import { Fragment, useId, useState } from 'react'
import type { ReactNode } from 'react'
import { Check, ImagePlus, Trash2 } from 'lucide-react'
import type { EchoAvatar } from '../lib/echo'
import { useEchoText } from '../lib/echo-name'
import { MET_ECHOES } from '../lib/echo-met'
import type { SalonAvatarChoice, SalonProfile } from '../lib/salon-profile'
import { assertSalonImagesFit, readSalonImage, SALON_AVATAR_PRESETS, SALON_IMAGE_MAX_BYTES } from '../lib/salon-profile'

type SalonAvatarPickerProps = {
  profile: SalonProfile
  echoAvatar: EchoAvatar
  onChange: (profile: SalonProfile) => void
}

// 長い名前を折り返すところ
const folded = (label: string) => label.split(/(?=ドラゴン|エコー|金融|人的|関係|経験)/).map((part, i) => <Fragment key={part}>{i > 0 && <wbr />}{part}</Fragment>)

const fileSizeLabel = `${Math.round(SALON_IMAGE_MAX_BYTES / 1024)}KB`

// アバターを選ぶ一覧。すみかの設定・全体管理・チャットルームで同じものを使う。
export default function SalonAvatarPicker({ profile, echoAvatar, onChange }: SalonAvatarPickerProps) {
  const name = useId()
  const echoText = useEchoText()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const choose = (avatarChoice: SalonAvatarChoice) => {
    setError('')
    if (avatarChoice !== profile.avatarChoice) onChange({ ...profile, avatarChoice })
  }

  const upload = async (file: File) => {
    setError('')
    setBusy(true)
    try {
      const avatar = await readSalonImage(file)
      const next: SalonProfile = { ...profile, avatar, avatarChoice: 'image' }
      assertSalonImagesFit(next, profile)
      onChange(next)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '画像を読み込めませんでした。')
    } finally {
      setBusy(false)
    }
  }

  const removeImage = () => {
    setError('')
    onChange({ ...profile, avatar: null, avatarChoice: profile.avatarChoice === 'image' ? 'echo' : profile.avatarChoice })
  }

  const met = MET_ECHOES.filter((echo) => profile.met.includes(echo.id))

  const option = (choice: SalonAvatarChoice, src: string, label: ReactNode, note?: ReactNode) => {
    const selected = profile.avatarChoice === choice
    return (
      <label key={choice} className={`salon-avatar-option${selected ? ' is-selected' : ''}`}>
        <input type="radio" name={name} value={choice} checked={selected} onChange={() => choose(choice)} />
        <span className="salon-avatar-face">
          <img src={src} alt="" draggable="false" />
          {selected && <span className="salon-avatar-check" aria-hidden="true"><Check size={12} strokeWidth={3} /></span>}
        </span>
        <span className="salon-avatar-label">{label}</span>
        {note && <small className="salon-avatar-note">{note}</small>}
      </label>
    )
  }

  return (
    <div className="salon-avatar-picker">
      <div className="salon-avatar-options" role="radiogroup" aria-label="アバター">
        {option('echo', echoAvatar.src, echoText('いまのエコー'), <>姿に合わせて<wbr />変わる</>)}
        {met.map((echo) => option(`met:${echo.id}`, echo.src, folded(echo.label), folded(echo.stage)))}
        {SALON_AVATAR_PRESETS.map((preset) => option(preset.id, preset.src, echoText(preset.label)))}
        {profile.avatar && option('image', profile.avatar, '自分の画像')}
        <label className={`salon-avatar-option is-upload${busy ? ' is-busy' : ''}`}>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            aria-label={`アバターにする画像を選ぶ（PNG・JPEG・WebP・GIF、${fileSizeLabel}まで）`}
            disabled={busy}
            onChange={(event) => {
              const input = event.currentTarget
              const file = input.files?.[0]
              if (!file) return
              void upload(file).finally(() => { input.value = '' })
            }}
          />
          <span className="salon-avatar-face"><ImagePlus size={21} aria-hidden="true" /></span>
          <span className="salon-avatar-label">{busy ? '読み込み中…' : profile.avatar ? '画像を変える' : '画像を選ぶ'}</span>
        </label>
      </div>
      <div className="salon-avatar-foot">
        <small>画像はPNG・JPEG・WebP・GIF、{fileSizeLabel}までです。このブラウザに保存されます。</small>
        {profile.avatar && (
          <button type="button" className="salon-avatar-remove" onClick={removeImage}>
            <Trash2 size={13} aria-hidden="true" />自分の画像を削除
          </button>
        )}
      </div>
      {error && <p className="salon-avatar-error" role="alert">{error}</p>}
    </div>
  )
}
