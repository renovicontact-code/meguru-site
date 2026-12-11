import { siteUrl } from '@/lib/site-root'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowUpRight, Film } from 'lucide-react'
import { loadVideoLearningUrl, saveVideoLearningUrl, VideoLearningLocalSaveError, vimeoEmbedUrl } from '../lib/video-learning'
import { accountsEnabled, errorMessage } from '../lib/account'

export default function VideoLearningSettings() {
  const [input, setInput] = useState(loadVideoLearningUrl)
  const [savedUrl, setSavedUrl] = useState(loadVideoLearningUrl)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  // 会員機能があるときは、保存するとサーバーから全員に配られる（開発環境では、これまでどおりこのブラウザだけ）
  const shared = accountsEnabled()

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (saving) return
    setMessage('')
    setError('')
    if (input.trim() && !vimeoEmbedUrl(input)) {
      setError('Vimeoの動画URLをhttps形式で入力してください。')
      return
    }
    setSaving(true)
    try {
      const result = await saveVideoLearningUrl(input)
      setInput(result.vimeoUrl)
      setSavedUrl(result.vimeoUrl)
      if (result.shared) setMessage(result.vimeoUrl ? 'Vimeo動画を保存し、全員の画面に反映しました。' : '動画設定を削除し、全員の画面に反映しました。')
      else setMessage(result.vimeoUrl ? 'Vimeo動画を保存しました。' : '動画設定を削除しました。')
    } catch (caught) {
      // サーバーに断られた（または通信できない）ときは、その理由を出す。入力内容はそのまま残す
      if (shared && !(caught instanceof VideoLearningLocalSaveError)) {
        setError(`保存できませんでした：${errorMessage(caught, '時間をおいてもう一度お試しください。')}`)
      } else {
        setError('このブラウザに保存できませんでした。入力内容を残したまま、もう一度お試しください。')
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="settings-admin-section video-learning-settings" aria-labelledby="video-learning-settings-title">
      <div className="settings-preference-row">
        <div className="settings-preference-icon" aria-hidden="true"><Film size={20} /></div>
        <div className="settings-preference-copy">
          <strong id="video-learning-settings-title">シーン2の動画設定</strong>
          <span>簡易動画ページに埋め込むVimeo動画を指定します</span>
        </div>
        <span className="settings-state">{savedUrl ? '設定済み' : '未設定'}</span>
      </div>
      <form className="video-learning-settings-form" onSubmit={save} noValidate>
        <label htmlFor="video-learning-vimeo-url">Vimeo動画URL</label>
        <div className="video-learning-settings-input-row">
          <input
            id="video-learning-vimeo-url"
            type="url"
            inputMode="url"
            value={input}
            maxLength={500}
            placeholder="https://vimeo.com/123456789"
            aria-invalid={Boolean(error)}
            aria-describedby="video-learning-settings-note video-learning-settings-error"
            onChange={(event) => {
              setInput(event.target.value)
              setMessage('')
              setError('')
            }}
          />
          <button type="submit" disabled={saving} aria-busy={saving}>{saving ? '保存しています…' : '保存する'}</button>
        </div>
        <p id="video-learning-settings-error" className="video-learning-settings-error" role="alert">{error}</p>
        <p className="video-learning-settings-message" role="status">{message}</p>
      </form>
      <p id="video-learning-settings-note" className="settings-admin-note">通常の動画URLと、非公開リンクを含むURLに対応します。空欄で保存すると設定を削除します。{shared ? '保存すると、すぐに全員の画面に反映されます。' : 'この設定は現在のブラウザに保存されます。'}</p>
      {savedUrl && vimeoEmbedUrl(savedUrl) && (
        <a className="video-learning-settings-open" href={siteUrl('video-learning/index.html')}>
          動画ページを確認<ArrowUpRight size={15} aria-hidden="true" />
        </a>
      )}
    </section>
  )
}
