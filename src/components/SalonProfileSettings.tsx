import { useId, useState } from 'react'
import { Check, ImagePlus, Plus, Trash2, Upload, UserRound, X } from 'lucide-react'
import type { SalonProfile, SalonRole, SalonRoleStyle } from '../lib/salon-profile'
import {
  createSalonRole,
  getActiveSalonRole,
  readSalonImage,
  SALON_DISPLAY_NAME_MAX_LENGTH,
  SALON_IMAGE_MAX_BYTES,
  SALON_ROLE_COLOR_PRESETS,
  SALON_ROLE_LIMIT,
  SALON_ROLE_NAME_MAX_LENGTH,
  salonRoleGradient,
  salonRoleNameStyle,
} from '../lib/salon-profile'

type SalonProfileSettingsProps = {
  profile: SalonProfile
  storageError: string
  onChange: (profile: SalonProfile) => void
}

const ROLE_STYLES: { id: SalonRoleStyle; label: string; description: string }[] = [
  { id: 'solid', label: 'ソリッド', description: '一つの色' },
  { id: 'gradient', label: 'グラデーション', description: '二色をなじませる' },
  { id: 'holographic', label: 'ホログラフィック', description: '三色と光の揺らぎ' },
]

const fileSizeLabel = `${Math.round(SALON_IMAGE_MAX_BYTES / 1024)}KB`

export default function SalonProfileSettings({ profile, storageError, onChange }: SalonProfileSettingsProps) {
  const groupId = useId()
  const [imageError, setImageError] = useState('')
  const [imageBusy, setImageBusy] = useState<'avatar' | 'role' | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const activeRole = getActiveSalonRole(profile)
  const previewName = profile.displayName.trim() || 'あなた'

  const updateRole = (patch: Partial<SalonRole>) => {
    if (!activeRole) return
    onChange({
      ...profile,
      roles: profile.roles.map((role) => role.id === activeRole.id ? { ...role, ...patch } : role),
    })
  }

  const addRole = () => {
    if (profile.roles.length >= SALON_ROLE_LIMIT) return
    const role = createSalonRole(profile.roles.length)
    setConfirmingDelete(false)
    setImageError('')
    onChange({ ...profile, roles: [...profile.roles, role], activeRoleId: role.id })
  }

  const deleteRole = () => {
    if (!activeRole || !confirmingDelete) return
    onChange({
      ...profile,
      roles: profile.roles.filter((role) => role.id !== activeRole.id),
      activeRoleId: null,
    })
    setConfirmingDelete(false)
    setImageError('')
  }

  const uploadImage = async (file: File, target: 'avatar' | 'role') => {
    setImageError('')
    setImageBusy(target)
    try {
      const image = await readSalonImage(file)
      if (target === 'avatar') onChange({ ...profile, avatar: image })
      else updateRole({ icon: image })
    } catch (error) {
      setImageError(error instanceof Error ? error.message : '画像を読み込めませんでした。')
    } finally {
      setImageBusy(null)
    }
  }

  const imageInput = (target: 'avatar' | 'role') => (
    <input
      type="file"
      accept="image/png,image/jpeg,image/webp,image/gif"
      aria-label={target === 'avatar' ? 'アバター画像を選択' : 'ロール画像を選択'}
      disabled={imageBusy !== null || (target === 'role' && !activeRole)}
      onChange={(event) => {
        const input = event.currentTarget
        const file = input.files?.[0]
        if (!file) return
        void uploadImage(file, target).finally(() => { input.value = '' })
      }}
    />
  )

  return (
    <section className="settings-salon-section" aria-labelledby="settings-salon-profile-title">
      <div className="settings-section-heading">
        <div>
          <span className="settings-kicker">SALON PROFILE</span>
          <h2 id="settings-salon-profile-title">プレイヤーの名前とアイコン</h2>
          <p>チャットと歓迎表示に使う本人の名前、ロール、アバターを設定します。</p>
        </div>
        <span>LOCAL PROFILE</span>
      </div>

      <div className="settings-salon-preview" aria-label="チャット表示のプレビュー">
        <span className="settings-salon-preview-label">CHAT PREVIEW</span>
        <div className="settings-salon-preview-message">
          <span className="discord-avatar is-self settings-salon-preview-avatar">
            {profile.avatar ? <img src={profile.avatar} alt="設定中のアバター" /> : '自'}
          </span>
          <div>
            <div className="settings-salon-preview-meta">
              <strong
                className={`settings-salon-name${activeRole ? ` salon-role-name is-${activeRole.style}` : ''}`}
                style={activeRole ? salonRoleNameStyle(activeRole) : undefined}
                data-role-style={activeRole?.style}
              >{previewName}</strong>
              {activeRole?.icon && (
                <img className="discord-role-icon" src={activeRole.icon} alt={`${activeRole.name}のロール画像`} title={activeRole.name} />
              )}
              <time>今</time>
            </div>
            <p>今日の学びを、ここにシェアします。</p>
          </div>
        </div>
      </div>

      <div className="settings-salon-profile-grid">
        <label className="settings-salon-display-name">
          <span>表示名 <small>{SALON_DISPLAY_NAME_MAX_LENGTH}文字まで</small></span>
          <input
            type="text"
            value={profile.displayName}
            maxLength={SALON_DISPLAY_NAME_MAX_LENGTH}
            placeholder="あなた"
            onChange={(event) => onChange({ ...profile, displayName: event.target.value })}
            onBlur={() => {
              if (!profile.displayName.trim()) onChange({ ...profile, displayName: 'あなた' })
            }}
          />
        </label>

        <div className="settings-salon-avatar-editor">
          <span className="discord-avatar is-self">
            {profile.avatar ? <img src={profile.avatar} alt="現在のアバター" /> : <UserRound size={23} aria-hidden="true" />}
          </span>
          <div>
            <strong>アバター画像</strong>
            <small>未設定なら、従来の文字アイコンを表示します。</small>
            <div className="settings-salon-image-actions">
              <label className="settings-salon-upload-button">
                <Upload size={15} aria-hidden="true" />{imageBusy === 'avatar' ? '読み込み中…' : '画像を選択'}
                {imageInput('avatar')}
              </label>
              {profile.avatar && (
                <button type="button" className="settings-salon-remove-image" onClick={() => onChange({ ...profile, avatar: null })}>
                  <X size={14} aria-hidden="true" />画像を削除
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="settings-salon-role-heading">
        <div>
          <h3>ロール</h3>
          <p>選んだロールの名前デザインと画像を、本人の投稿へ適用します。</p>
        </div>
        <button type="button" className="settings-salon-add-role" onClick={addRole} disabled={profile.roles.length >= SALON_ROLE_LIMIT}>
          <Plus size={15} aria-hidden="true" />新しいロール <small>{profile.roles.length}/{SALON_ROLE_LIMIT}</small>
        </button>
      </div>

      <div className="settings-salon-role-list" role="group" aria-label="適用するロール">
        <button
          type="button"
          className={!activeRole ? 'is-active' : ''}
          aria-pressed={!activeRole}
          onClick={() => { setConfirmingDelete(false); onChange({ ...profile, activeRoleId: null }) }}
        >
          <span className="settings-salon-role-none" aria-hidden="true" />
          <span>ロールなし</span>
          {!activeRole && <Check size={13} aria-hidden="true" />}
        </button>
        {profile.roles.map((role) => {
          const selected = role.id === activeRole?.id
          return (
            <button
              type="button"
              key={role.id}
              className={selected ? 'is-active' : ''}
              aria-pressed={selected}
              title={role.name}
              onClick={() => { setConfirmingDelete(false); setImageError(''); onChange({ ...profile, activeRoleId: role.id }) }}
            >
              <span
                className="settings-salon-role-swatch"
                style={role.style === 'solid'
                  ? { backgroundColor: role.primaryColor }
                  : { backgroundImage: salonRoleGradient(role) }}
                aria-hidden="true"
              >{role.icon && <img src={role.icon} alt="" />}</span>
              <span>{role.name}</span>
              {selected && <Check size={13} aria-hidden="true" />}
            </button>
          )
        })}
      </div>

      {activeRole ? (
        <div className="settings-salon-role-editor" data-role-id={activeRole.id}>
          <div className="settings-salon-role-editor-heading">
            <div><span>ROLE APPEARANCE</span><h3>ロールを編集 — {activeRole.name}</h3></div>
            {!confirmingDelete ? (
              <button type="button" onClick={() => setConfirmingDelete(true)}><Trash2 size={14} aria-hidden="true" />削除</button>
            ) : (
              <div className="settings-salon-delete-confirm" role="alert">
                <span>削除しますか？</span>
                <button type="button" onClick={() => setConfirmingDelete(false)}>やめる</button>
                <button type="button" className="is-confirm" onClick={deleteRole}>削除する</button>
              </div>
            )}
          </div>

          <label className="settings-salon-role-name-field">
            <span>ロール名 <small>{SALON_ROLE_NAME_MAX_LENGTH}文字まで</small></span>
            <input
              type="text"
              value={activeRole.name}
              maxLength={SALON_ROLE_NAME_MAX_LENGTH}
              onChange={(event) => updateRole({ name: event.target.value })}
              onBlur={() => { if (!activeRole.name.trim()) updateRole({ name: '新しいロール' }) }}
            />
          </label>

          <fieldset className="settings-salon-style-field">
            <legend>ロールスタイル</legend>
            <div role="radiogroup" aria-label="ロールスタイル">
              {ROLE_STYLES.map((style) => {
                const styleRole = { ...activeRole, style: style.id }
                return (
                  <label key={style.id} className={activeRole.style === style.id ? 'is-selected' : ''}>
                    <input
                      type="radio"
                      name={`${groupId}-role-style`}
                      value={style.id}
                      checked={activeRole.style === style.id}
                      onChange={() => updateRole({ style: style.id })}
                    />
                    <span className="settings-salon-style-name-wrap">
                      <strong className={`salon-role-name is-${style.id}`} style={salonRoleNameStyle(styleRole)}>{previewName}</strong>
                      <small>{style.description}</small>
                    </span>
                    <b>{style.label}</b>
                  </label>
                )
              })}
            </div>
          </fieldset>

          <fieldset className="settings-salon-color-field">
            <legend>ロールの色 <small>{activeRole.style === 'solid' ? '表示名の色' : activeRole.style === 'gradient' ? '二色を組み合わせます' : '三色とハイライトで表現します'}</small></legend>
            <div className="settings-salon-color-grid">
              {([
                ['primaryColor', '1色目', activeRole.primaryColor],
                ['secondaryColor', '2色目', activeRole.secondaryColor],
                ['tertiaryColor', '3色目', activeRole.tertiaryColor],
              ] as const).slice(0, activeRole.style === 'solid' ? 1 : activeRole.style === 'gradient' ? 2 : 3).map(([key, label, value]) => (
                <label key={key}>
                  <span>{label}</span>
                  <span className="settings-salon-color-input">
                    <input type="color" value={value} aria-label={`${label}の色`} onChange={(event) => updateRole({ [key]: event.target.value })} />
                    <output>{value.toUpperCase()}</output>
                  </span>
                </label>
              ))}
            </div>
            <div className="settings-salon-palette" role="group" aria-label="1色目のカラーパレット">
              {SALON_ROLE_COLOR_PRESETS.map((color) => (
                <button
                  type="button"
                  key={color}
                  style={{ backgroundColor: color }}
                  className={activeRole.primaryColor === color ? 'is-selected' : ''}
                  aria-label={`1色目を${color}にする`}
                  aria-pressed={activeRole.primaryColor === color}
                  onClick={() => updateRole({ primaryColor: color })}
                >{activeRole.primaryColor === color && <Check size={13} aria-hidden="true" />}</button>
              ))}
            </div>
            {activeRole.style !== 'solid' && (
              <label className="settings-salon-angle">
                <span>グラデーションの向き</span>
                <input
                  type="range"
                  min="0"
                  max="360"
                  step="5"
                  value={activeRole.angle}
                  aria-label="グラデーションの向き"
                  aria-valuetext={`${activeRole.angle}度`}
                  onChange={(event) => updateRole({ angle: Number(event.target.value) })}
                />
                <output>{activeRole.angle}°</output>
              </label>
            )}
          </fieldset>

          <div className="settings-salon-role-image-editor">
            <div className="settings-salon-role-image-frame">
              {activeRole.icon ? <img src={activeRole.icon} alt={`${activeRole.name}のロール画像`} /> : <ImagePlus size={25} strokeWidth={1.4} aria-hidden="true" />}
            </div>
            <div>
              <strong>ロール画像</strong>
              <p>設定すると、チャットの表示名のすぐ後ろに小さく並びます。</p>
              <div className="settings-salon-image-actions">
                <label className="settings-salon-upload-button">
                  <Upload size={15} aria-hidden="true" />{imageBusy === 'role' ? '読み込み中…' : '画像を選択'}
                  {imageInput('role')}
                </label>
                {activeRole.icon && (
                  <button type="button" className="settings-salon-remove-image" onClick={() => updateRole({ icon: null })}>
                    <X size={14} aria-hidden="true" />画像を削除
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="settings-salon-role-empty">
          <p>ロールを追加すると、ソリッド・グラデーション・ホログラフィックから名前の見た目を作れます。</p>
          {profile.roles.length === 0 && <button type="button" onClick={addRole}><Plus size={15} aria-hidden="true" />最初のロールを作る</button>}
        </div>
      )}

      <p className="settings-salon-image-note">画像形式：PNG・JPEG・WebP・GIF、各{fileSizeLabel}以下。画像の縦横比は保ち、円形に切り抜いて表示します。</p>
      {imageError && <p className="settings-salon-error" role="alert">{imageError}</p>}
      {storageError && <p className="settings-salon-error" role="alert">{storageError}</p>}
      <p className="settings-salon-local-note">この設定は現在のブラウザだけに保存されます。ほかの参加者や別端末には共有されません。</p>
    </section>
  )
}
