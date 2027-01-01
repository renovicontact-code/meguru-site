import { useEffect, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { LogOut, Music, Play, Settings2, Smartphone, Sparkles, UserRound, Users, Volume2, VolumeX, X } from 'lucide-react'
import { fetchHomeFilm } from 'virtual:home-film'
import type { SalonProfile } from '../lib/salon-profile'
import { SALON_DISPLAY_NAME_MAX_LENGTH } from '../lib/salon-profile'
import { useEchoText } from '../lib/echo-name'
import { ECHO_APPEARANCES, ECHO_NAME_MAX_LENGTH, echoAppearance, financialEchoVitalityState } from '../lib/echo'
import type { EchoAppearanceOptions, EchoAvatar, EchoStage } from '../lib/echo'
import type { GenreId } from '../lib/data'
import { homeScreenDevice } from '../lib/home-screen'
import type { Phone } from '../lib/home-screen'
import { salonAvatarSrc } from '../lib/salon-profile'
import SalonAvatarPicker from './SalonAvatarPicker'
import SalonProfileSettings from './SalonProfileSettings'
import NotificationSettings from './NotificationSettings'
import { siteUrl } from '@/lib/site-root'
import { accountsEnabled, currentMember, errorMessage, isAdmin, logout, ROLE_LABELS } from '../lib/account'
import { SANCTUARY_BGM_TRACKS } from '../lib/sound'
import type { SanctuaryBgmChoice } from '../lib/sound'

type SettingsDialogProps = {
  soundOn: boolean
  reduced: boolean
  bgmVolume: number
  sanctuaryBgmChoice: SanctuaryBgmChoice
  // いま、トップページのBGMが実際に流れているか（チャットルームなど、ほかの画面から開いたときは false）
  sanctuaryBgmPlaying: boolean
  financialVitality: number
  customName: string | null
  defaultName: string
  canRename: boolean
  salonProfile: SalonProfile
  echoAvatar: EchoAvatar
  // 生命力のプレビューに使う、いまのエコーの姿（卵のときは幼児期の森系で見せる）
  echoLook?: { stage: EchoStage; form: GenreId } & Pick<EchoAppearanceOptions, 'rebelType' | 'asset'>
  onSalonProfileChange: (profile: SalonProfile) => void
  onRename: (name: string | null) => void
  onFinancialVitalityCommit: (value: number) => void
  onSoundChange: (enabled: boolean) => void
  onBgmVolumeChange: (volume: number) => void
  onSanctuaryBgmChoiceChange: (choice: SanctuaryBgmChoice) => void
  onReducedChange: (reduced: boolean) => void
  onOpenHomeGuide: (phone: Phone, button: HTMLElement) => void
  onClose: () => void
}

// トップページのBGMの選択肢（曲は src/lib/sound.ts の SANCTUARY_BGM_TRACKS に足すと、ここにも並ぶ）
// 曲数は number として扱う（一覧は as const のため、そのままでは曲を足したときに型の比較が通らなくなる）
const SANCTUARY_BGM_TRACK_COUNT: number = SANCTUARY_BGM_TRACKS.length
const SANCTUARY_BGM_OPTIONS: Array<{ id: SanctuaryBgmChoice; title: string; note: string }> = [
  { id: 'auto', title: 'おまかせ', note: SANCTUARY_BGM_TRACK_COUNT === 2 ? '2曲を交互に' : `${SANCTUARY_BGM_TRACK_COUNT}曲をかわるがわる` },
  ...SANCTUARY_BGM_TRACKS.map((track) => ({ id: track.id, title: track.title, note: 'この曲をくり返す' })),
]

const FINANCIAL_VITALITY_PRESETS = [
  { value: 100, label: '通常' },
  { value: 60, label: 'しょんぼり' },
  { value: 40, label: 'ぐったり' },
  { value: 10, label: 'うずくまり' },
]

export default function SettingsDialog({ soundOn, reduced, bgmVolume, sanctuaryBgmChoice, sanctuaryBgmPlaying, financialVitality, customName, defaultName, canRename, salonProfile, echoAvatar, echoLook, onSalonProfileChange, onRename, onFinancialVitalityCommit, onSoundChange, onBgmVolumeChange, onSanctuaryBgmChoiceChange, onReducedChange, onOpenHomeGuide, onClose }: SettingsDialogProps) {
  const echoText = useEchoText()
  const [draftVitality, setDraftVitality] = useState(financialVitality)
  const [vitalityInput, setVitalityInput] = useState(String(financialVitality))
  const [nameInput, setNameInput] = useState(customName ?? '')
  const [playerNameInput, setPlayerNameInput] = useState(salonProfile.displayName)
  const vitalityState = financialEchoVitalityState(draftVitality)
  const previewLook = echoLook && echoLook.stage > 0 ? echoLook : { stage: 1 as EchoStage, form: 'financial' as GenreId }
  const vitalityPreview = echoAppearance(previewLook.stage, previewLook.form, { rebelType: previewLook.rebelType, asset: previewLook.asset, vitality: draftVitality })
  // ログイン中の会員（会員機能のない開発環境では null。アカウントの欄を出さない）
  const member = accountsEnabled() ? currentMember() : null
  // 生命力を手で変える確認用の操作は、管理者だけ（会員の記録はサーバーに保存され、管理者が見るため）
  const canTestVitality = isAdmin()
  // ホーム画面に追加する方法は、いま使っている端末のものを先に出す。動画は、押したらすぐ始まるように、先に取ってきておく
  const [{ phone, ipad, fromIcon }] = useState(homeScreenDevice)
  useEffect(() => { fetchHomeFilm().catch(() => {}) }, [])
  const [loggingOut, setLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const signOut = () => {
    if (loggingOut) return
    setLoggingOut(true)
    setLogoutError('')
    // 未送信の記録を送ってから、この端末の記録を消してログイン画面へ移る。
    // サーバーでログアウトできなかったときは、記録を消さずにこの画面で知らせる（共用の端末でログインが残らないように）
    logout().catch((error: unknown) => {
      setLoggingOut(false)
      setLogoutError(errorMessage(error, 'ログアウトできませんでした。もう一度お試しください。'))
    })
  }

  const commitPlayerName = () => {
    const trimmed = playerNameInput.trim()
    if (!trimmed) {
      setPlayerNameInput(salonProfile.displayName)
      return
    }
    if (trimmed !== salonProfile.displayName) {
      onSalonProfileChange({ ...salonProfile, displayName: trimmed })
    }
    setPlayerNameInput(trimmed)
  }

  const commitName = () => {
    const trimmed = nameInput.trim()
    const next = trimmed === '' ? null : trimmed
    if (next !== customName) onRename(next)
    setNameInput(next ?? '')
  }

  const updateVitalityDraft = (value: number) => {
    setDraftVitality(value)
    setVitalityInput(String(value))
  }

  const commitVitalityInput = () => {
    const parsed = vitalityInput.trim() === '' ? Number.NaN : Number(vitalityInput)
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 100) {
      setVitalityInput(String(draftVitality))
      return
    }
    updateVitalityDraft(parsed)
    onFinancialVitalityCommit(parsed)
  }

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="settings-overlay" />
        <Dialog.Content className="settings-content" aria-describedby="settings-description">
          <header className="settings-header">
            <div>
              <span className="settings-kicker">SANCTUARY SETTINGS</span>
              <Dialog.Title>すみかの設定</Dialog.Title>
              <Dialog.Description id="settings-description">音・通知・ホーム画面への追加など</Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button type="button" className="settings-close" aria-label="設定を閉じる"><X size={20} /></button>
            </Dialog.Close>
          </header>

          <div className="settings-body">
            {member && (
              <section className="settings-admin-section settings-account-section" aria-labelledby="settings-account-title">
                <div className="settings-preference-row">
                  <div className="settings-preference-icon" aria-hidden="true"><UserRound size={20} /></div>
                  <div className="settings-preference-copy">
                    <strong id="settings-account-title">アカウント</strong>
                    <span>{member.name || member.loginId}（ログインID：{member.loginId}）</span>
                  </div>
                  <span className="settings-state">{ROLE_LABELS[member.role]}</span>
                </div>
                <div className="overall-management-book-actions">
                  <a className="overall-management-book-open" href={siteUrl('account/')}><UserRound size={16} /><span>アカウント設定</span></a>
                  {member.role === 'admin' && <a className="overall-management-book-open" href={siteUrl('admin/')}><Users size={16} /><span>会員管理</span></a>}
                  <button type="button" className="overall-management-book-open" onClick={signOut} disabled={loggingOut} aria-busy={loggingOut}><LogOut size={16} /><span>{loggingOut ? 'ログアウトしています…' : 'ログアウト'}</span></button>
                </div>
                {logoutError && <p className="settings-admin-note" role="alert" style={{ color: '#b3261e' }}>{logoutError}</p>}
                <p className="settings-admin-note">学びの記録はアカウントに保存され、ほかの端末でログインしても続きから使えます。</p>
              </section>
            )}

            <section className="settings-admin-section settings-home-section" aria-labelledby="settings-home-screen-title">
              {/* 行そのものを押しても、いまの端末のやり方がひらく */}
              <button type="button" className="settings-preference-row is-wide" onClick={(event) => onOpenHomeGuide(phone ?? 'iphone', event.currentTarget)}>
                <span className="settings-preference-icon" aria-hidden="true"><Smartphone size={20} /></span>
                <span className="settings-preference-copy">
                  <strong id="settings-home-screen-title">ホーム画面に追加</strong>
                  <span>{fromIcon ? 'いまは、ホーム画面の「めぐる」からひらいています' : <>アイコンひとつで、ひらけます。<br />やり方を、短い動画で見られます</>}</span>
                </span>
              </button>
              <div className="overall-management-book-actions">
                {(phone === 'android' ? ['android', 'iphone'] as const : ['iphone', 'android'] as const).map((id) => (
                  <button key={id} type="button" className={`overall-management-book-open${id === phone ? ' is-create' : ''}`} onClick={(event) => onOpenHomeGuide(id, event.currentTarget)}><Play size={16} /><span>{id === 'android' ? 'Android' : ipad ? 'iPad' : 'iPhone'}のやり方</span></button>
                ))}
              </div>
            </section>

            <section className="settings-name-section" aria-labelledby="settings-player-name-title">
              <div className="settings-section-heading">
                <div>
                  <span className="settings-kicker">PLAYER NAME</span>
                  <h2 id="settings-player-name-title">プレイヤーの名前</h2>
                  <p>歓迎表示とサロンの本人表示に使う名前です。{member ? '変更はアカウントに保存されます。' : '変更はこのブラウザに保存されます。'}</p>
                </div>
              </div>
              <input
                type="text"
                className="rename-input settings-name-input"
                value={playerNameInput}
                maxLength={SALON_DISPLAY_NAME_MAX_LENGTH}
                placeholder="あなた"
                aria-label="プレイヤーの新しい名前"
                onChange={(event) => setPlayerNameInput(event.target.value)}
                onBlur={commitPlayerName}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    event.currentTarget.blur()
                  }
                }}
              />
            </section>

            <section className="settings-name-section settings-avatar-section" aria-labelledby="settings-player-avatar-title">
              <div className="settings-section-heading">
                <div>
                  <span className="settings-kicker">PLAYER ICON</span>
                  <h2 id="settings-player-avatar-title">
                    <span className="discord-avatar is-self settings-avatar-current"><img src={salonAvatarSrc(salonProfile, echoAvatar.src)} alt="" /></span>
                    アバター
                  </h2>
                  <p>{echoText('チャットルームで名前の横に出るアイコンです。はじめは、いまのエコーの姿になっています。')}</p>
                </div>
              </div>
              <SalonAvatarPicker profile={salonProfile} echoAvatar={echoAvatar} onChange={onSalonProfileChange} />
            </section>

            {/* チャットのロール。管理者は全体管理で設定するので、ここには一般の会員にだけ出す */}
            {member && !isAdmin() && (
              <SalonProfileSettings rolesOnly profile={salonProfile} echoAvatar={echoAvatar} storageError="" onChange={onSalonProfileChange} />
            )}

            {canRename && (
              <section className="settings-name-section" aria-labelledby="settings-name-title">
                <div className="settings-section-heading">
                  <div>
                    <span className="settings-kicker">ECHO'S NAME</span>
                    <h2 id="settings-name-title">{echoText('エコーの名前')}</h2>
                    <p>{echoText('すみかに表示される呼び名です。')}空にすると「{defaultName}」に戻ります。</p>
                  </div>
                </div>
                <input
                  type="text"
                  className="rename-input settings-name-input"
                  value={nameInput}
                  maxLength={ECHO_NAME_MAX_LENGTH}
                  placeholder={defaultName}
                  aria-label={echoText('エコーの新しい名前')}
                  onChange={(event) => setNameInput(event.target.value)}
                  onBlur={commitName}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      event.currentTarget.blur()
                    }
                  }}
                />
              </section>
            )}

            <section className="settings-preferences" aria-label="音と演出">
              <div className="settings-preference-row">
                <div className="settings-preference-icon" aria-hidden="true">{soundOn ? <Volume2 size={20} /> : <VolumeX size={20} />}</div>
                <div className="settings-preference-copy">
                  <strong>音声</strong>
                  <span>{soundOn ? 'BGMと効果音を再生します' : 'BGMと効果音を停止します'}</span>
                </div>
                <span className="settings-state">{soundOn ? 'オン' : 'オフ'}</span>
                <button
                  type="button"
                  className="setting-switch"
                  role="switch"
                  aria-checked={soundOn}
                  aria-label="音声"
                  onClick={() => onSoundChange(!soundOn)}
                ><span /></button>
              </div>

              <div className="settings-preference-row settings-volume-row">
                <div className="settings-preference-icon" aria-hidden="true"><Volume2 size={20} /></div>
                <div className="settings-preference-copy">
                  <strong>BGM音量</strong>
                  <span>すみか・選書と記入・孵化と進化のBGMを調整します</span>
                </div>
                <div className="settings-volume-control">
                  <input
                    id="bgm-volume-setting"
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={bgmVolume}
                    aria-label="BGM音量"
                    aria-valuetext={`${bgmVolume}％`}
                    onInput={(event) => onBgmVolumeChange(Number(event.currentTarget.value))}
                    onChange={(event) => onBgmVolumeChange(Number(event.target.value))}
                  />
                  <output htmlFor="bgm-volume-setting" aria-hidden="true">{bgmVolume}%</output>
                </div>
              </div>

              {/* 曲が1曲だけのあいだは、選ぶものがないので出さない */}
              {SANCTUARY_BGM_TRACK_COUNT > 1 && (
              <div className="settings-preference-row settings-bgm-row">
                <div className="settings-preference-icon" aria-hidden="true"><Music size={20} /></div>
                <div className="settings-preference-copy">
                  <strong id="sanctuary-bgm-title">トップページのBGM</strong>
                  <span>{!soundOn ? '音声がオフのため、いまは流れません' : sanctuaryBgmPlaying ? '選んだ曲に、すぐ切り替わります' : 'トップページにもどると、選んだ曲が流れます'}</span>
                </div>
                <div className="settings-bgm-options" role="radiogroup" aria-labelledby="sanctuary-bgm-title">
                  {SANCTUARY_BGM_OPTIONS.map((option) => {
                    const checked = option.id === sanctuaryBgmChoice
                    return (
                      <label key={option.id} className="settings-bgm-option" data-state={checked ? 'checked' : 'unchecked'}>
                        <input
                          type="radio"
                          name="sanctuary-bgm"
                          value={option.id}
                          checked={checked}
                          onChange={() => onSanctuaryBgmChoiceChange(option.id)}
                        />
                        <span className="settings-bgm-mark" aria-hidden="true">
                          {checked && sanctuaryBgmPlaying ? <span className="settings-bgm-playing"><i /><i /><i /></span> : <span className="settings-bgm-dot" />}
                        </span>
                        <span className="settings-bgm-copy">
                          <strong>{option.title}</strong>
                          <small>{option.note}</small>
                        </span>
                      </label>
                    )
                  })}
                </div>
              </div>
              )}

              <div className="settings-preference-row">
                <div className="settings-preference-icon" aria-hidden="true"><Sparkles size={20} /></div>
                <div className="settings-preference-copy">
                  <strong>演出・アニメーション</strong>
                  <span>{reduced ? '演出を止め、静かな表示にします' : '標準の演出を再生します'}</span>
                </div>
                <span className="settings-state">{reduced ? 'オフ' : '標準'}</span>
                <button
                  type="button"
                  className="setting-switch"
                  role="switch"
                  aria-checked={!reduced}
                  aria-label="演出とアニメーション"
                  onClick={() => onReducedChange(!reduced)}
                ><span /></button>
              </div>

              <NotificationSettings onOpenHomeGuide={onOpenHomeGuide} />
            </section>

            {canTestVitality && <section
              className="settings-vitality-section"
              aria-labelledby="financial-vitality-title"
              data-vitality={draftVitality}
              data-vitality-state={vitalityState.id}
            >
              <div className="settings-vitality-preview">
                <div className="settings-vitality-image-frame">
                  <img
                    src={vitalityPreview.src}
                    alt={`${vitalityPreview.alt}、状態は${vitalityState.label}`}
                    draggable="false"
                    data-vitality-preview={vitalityState.id}
                    onError={(event) => {
                      // 状態別画像が公開環境にまだ無い場合は、完成形の画像へ戻す。
                      const fallback = ECHO_APPEARANCES[1].src
                      const image = event.currentTarget
                      if (!image.src.endsWith(fallback)) image.src = fallback
                    }}
                  />
                </div>
                <div className="settings-vitality-reading" aria-live="polite">
                  <strong>{draftVitality}</strong><span>/ 100</span><small>{vitalityState.label}</small>
                </div>
              </div>

              <div className="settings-vitality-controls">
                <div className="settings-vitality-heading">
                  <div>
                    <span className="settings-kicker">FINANCIAL ECHO</span>
                    <h2 id="financial-vitality-title">金融資産エコーの生命力</h2>
                    <p>学びの間隔と偏りで自動低下し、学びを与えると回復します。各段階は手動でも確認できます</p>
                  </div>
                  <span className={`settings-vitality-state is-${vitalityState.id}`}>{vitalityState.label}</span>
                </div>

                <div className="settings-vitality-value-row">
                  <label htmlFor="financial-vitality-number">現在値</label>
                  <div>
                    <input
                      id="financial-vitality-number"
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      inputMode="numeric"
                      value={vitalityInput}
                      aria-label="金融資産エコーの生命力（数値）"
                      onChange={(event) => {
                        const value = event.target.value
                        setVitalityInput(value)
                        const parsed = value.trim() === '' ? Number.NaN : Number(value)
                        if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 100) {
                          setDraftVitality(parsed)
                        }
                      }}
                      onBlur={commitVitalityInput}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault()
                          event.currentTarget.blur()
                        }
                      }}
                    />
                    <span>/ 100</span>
                  </div>
                </div>

                <input
                  id="financial-vitality-range"
                  className="settings-vitality-range"
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={draftVitality}
                  aria-label="金融資産エコーの生命力"
                  aria-valuetext={`${draftVitality}、${vitalityState.label}`}
                  onChange={(event) => updateVitalityDraft(Number(event.target.value))}
                  onPointerUp={(event) => onFinancialVitalityCommit(Number(event.currentTarget.value))}
                  onKeyUp={(event) => {
                    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) {
                      onFinancialVitalityCommit(Number(event.currentTarget.value))
                    }
                  }}
                  onBlur={(event) => onFinancialVitalityCommit(Number(event.currentTarget.value))}
                />

                <div className="settings-vitality-presets" aria-label="生命力の確認用プリセット">
                  {FINANCIAL_VITALITY_PRESETS.map((preset) => (
                    <button
                      key={preset.value}
                      type="button"
                      aria-pressed={draftVitality === preset.value}
                      data-active={draftVitality === preset.value}
                      onClick={() => {
                        updateVitalityDraft(preset.value)
                        onFinancialVitalityCommit(preset.value)
                      }}
                    >
                      <strong>{preset.value}</strong><span>：{preset.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </section>}


          </div>

          <footer className="settings-footer">
            <span><Settings2 size={14} /> {member ? '設定はアカウントに保存されます' : '設定はこのブラウザに保存されます'}</span>
            <Dialog.Close asChild><button type="button" className="settings-done">完了</button></Dialog.Close>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
