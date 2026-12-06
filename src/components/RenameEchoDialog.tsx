import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { ECHO_NAME_MAX_LENGTH } from '../lib/echo'

type RenameEchoDialogProps = {
  currentName: string | null
  defaultName: string
  onSave: (name: string | null) => void
  onClose: () => void
}

export default function RenameEchoDialog({ currentName, defaultName, onSave, onClose }: RenameEchoDialogProps) {
  const [value, setValue] = useState(currentName ?? '')

  const save = () => {
    onSave(value.trim() || null)
    onClose()
  }

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="settings-overlay" />
        <Dialog.Content className="settings-content rename-content" aria-describedby="rename-description">
          <header className="settings-header">
            <div>
              <span className="settings-kicker">ECHO'S NAME</span>
              <Dialog.Title>名前をつけ直す</Dialog.Title>
              <Dialog.Description id="rename-description">新しい名前を教えてください。空のままにすると、名前をつける前の呼び名に戻ります。</Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button type="button" className="settings-close" aria-label="閉じる"><X size={20} /></button>
            </Dialog.Close>
          </header>
          <div className="rename-form">
            <input
              type="text"
              className="rename-input"
              value={value}
              maxLength={ECHO_NAME_MAX_LENGTH}
              placeholder={currentName ?? defaultName}
              aria-label="新しい名前"
              autoFocus
              onChange={(event) => setValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  save()
                }
              }}
            />
            <div className="rename-actions">
              <Dialog.Close asChild>
                <button type="button" className="text-light-button">やめる</button>
              </Dialog.Close>
              <button type="button" className="primary-light-button" onClick={save}>この名前にする</button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
