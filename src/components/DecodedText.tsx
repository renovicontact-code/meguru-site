import { useEffect, useState } from 'react'

const GLYPHS = ['0', '1', 'ア', 'イ', 'ウ', 'エ', 'オ', 'カ', 'キ', 'ク', 'ケ', 'コ', '＃', '＊', '＋', '＝', '◇', '△', '□']

export default function DecodedText({ text, reduced = false, startDelay = 0 }: { text: string; reduced?: boolean; startDelay?: number }) {
  const [output, setOutput] = useState(text)

  useEffect(() => {
    if (reduced) {
      setOutput(text)
      return
    }
    const characters = Array.from(text)
    const startedAt = performance.now() + startDelay
    setOutput(characters.map((_, index) => GLYPHS[index % GLYPHS.length]).join(''))
    let frame = 0
    const reveal = (now: number) => {
      const elapsed = now - startedAt
      const revealed = Math.min(characters.length, Math.max(0, Math.floor(elapsed / 26)))
      setOutput(characters.map((character, index) => index < revealed ? character : GLYPHS[(index + revealed) % GLYPHS.length]).join(''))
      if (revealed < characters.length) frame = window.requestAnimationFrame(reveal)
    }
    frame = window.requestAnimationFrame(reveal)
    return () => window.cancelAnimationFrame(frame)
  }, [text, reduced, startDelay])

  return <>
    <span aria-hidden="true">{output}</span>
    <span className="sr-only">{text}</span>
  </>
}
