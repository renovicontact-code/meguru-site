import { siteUrl } from '@/lib/site-root'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowUpRight, Film } from 'lucide-react'
import { loadVideoLearningUrl, saveVideoLearningUrl, vimeoEmbedUrl } from '../lib/video-learning'

export default function VideoLearningSettings() {
  const [input, setInput] = useState(loadVideoLearningUrl)
  const [savedUrl, setSavedUrl] = useState(loadVideoLearningUrl)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const save = (event: FormEvent) => {
    event.preventDefault()
    setMessage('')
    setError('')
    if (input.trim() && !vimeoEmbedUrl(input)) {
      setError('Vimeoの動画URLをhttps形式で入力してください。')
      return
    }
    try {
      const next = saveVideoLearningUrl(input)
      setInput(next)
      setSavedUrl(next)
      setMessage(next ? 'Vimeo動画を保存しました。' : '動画設定を削除しました。')
    } catch {
      setError('このブラウザに保存できませんでした。入力内容を残したまま、もう一度お試しください。')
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
          <button type="submit">保存する</button>
        </div>
        <p id="video-learning-settings-error" className="video-learning-settings-error" role="alert">{error}</p>
        <p className="video-learning-settings-message" role="status">{message}</p>
      </form>
      <p id="video-learning-settings-note" className="settings-admin-note">通常の動画URLと、非公開リンクを含むURLに対応します。空欄で保存すると設定を削除します。この設定は現在のブラウザに保存されます。</p>
      {savedUrl && vimeoEmbedUrl(savedUrl) && (
        <a className="video-learning-settings-open" href={siteUrl('video-learning/index.html')}>
          動画ページを確認<ArrowUpRight size={15} aria-hidden="true" />
        </a>
      )}
    </section>
  )
}
