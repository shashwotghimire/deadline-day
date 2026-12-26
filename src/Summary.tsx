import { useEffect, useState, type ReactNode } from 'react'
import { MAX_TOTAL, dayNumber, msToMidnight, totalOf, type Result, type Transfer } from './daily'
import { drawShareCard } from './shareCard'
import { playButton } from './sound'

/** A link is only worth sharing once the game lives somewhere public. */
const LOCAL = /^(127\.|10\.|192\.168\.|\[::1\])|(^|\.)localhost$/.test(location.hostname)
const LINK = LOCAL ? undefined : location.origin + location.pathname

interface Props {
  title: string
  day: number
  results: Result[]
  streak: number
  best: number
  /** The switch to the other game. */
  modes: ReactNode
  /** The result as text to share, ending with the link if there is one. */
  text: (url?: string) => string
  rows: { transfer: Transfer; detail: string }[]
  onNewDay: () => void
  onReplay: () => void
}

export function Summary({ title, day, results, streak, best, modes, text: textWith, rows, onNewDay, onReplay }: Props) {
  const total = totalOf(results)
  const text = textWith(LINK)

  const [image, setImage] = useState<{ file: File; url: string } | null>(null)
  const [status, setStatus] = useState('')
  useEffect(() => {
    let url = ''
    let live = true
    void drawShareCard(title, day, results, streak).then((blob) => {
      if (!blob || !live) return
      url = URL.createObjectURL(blob)
      setImage({ url, file: new File([blob], `${title.toLowerCase().replaceAll(' ', '-')}-${day}.png`, { type: 'image/png' }) })
    })
    return () => {
      live = false
      URL.revokeObjectURL(url)
    }
  }, [title, day, results, streak])

  async function copy() {
    playButton()
    try {
      await navigator.clipboard.writeText(text)
      setStatus('Result copied')
    } catch {
      setStatus('Copying was blocked. Save the image instead.')
    }
  }
  async function share() {
    playButton()
    const files = image && navigator.canShare?.({ files: [image.file] }) ? [image.file] : undefined
    try {
      await navigator.share({ text, files })
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setStatus('Sharing failed. Try copying the result.')
    }
  }

  return (
    <section className="summary">
      {modes}
      <div className="card-image">
        {image && <img src={image.url} width={1080} height={1080} alt={`${title}, day ${day}: ${total} out of ${MAX_TOTAL}`} />}
      </div>
      <div className="actions">
        {'share' in navigator
          ? <button type="button" className="main" onClick={share}>Share result</button>
          : image && <a className="button" href={image.url} download={image.file.name}>Save image</a>}
        <button type="button" className={'share' in navigator ? '' : 'main'} onClick={copy}>Copy result</button>
      </div>
      <p className="status" role="status">{status}</p>
      {import.meta.env.DEV && <button type="button" className="dev" onClick={onReplay}>Play again (dev only)</button>}

      <dl className="stats">
        <div><dt>Streak</dt><dd>{streak}</dd></div>
        <div><dt>Best streak</dt><dd>{best}</dd></div>
        <NextDay day={day} onNewDay={onNewDay} />
      </dl>

      <h2>Today’s five</h2>
      <ol className="five">
        {rows.map(({ transfer: t, detail }, i) => (
          <li key={t.id}>
            <img src={t.photo.file} alt="" />
            <div>
              <strong>{t.player}</strong>
              <span>{detail}</span>
            </div>
            <b className={results[i].kind === 'exact' ? 'gold' : ''}>{results[i].score}</b>
          </li>
        ))}
      </ol>
    </section>
  )
}

function NextDay({ day, onNewDay }: { day: number; onNewDay: () => void }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  if (dayNumber(now) > day) return <div><button type="button" className="main" onClick={onNewDay}>Play today</button></div>
  const seconds = Math.ceil(msToMidnight(now) / 1000)
  const pad = (n: number) => String(Math.floor(n)).padStart(2, '0')
  return <div><dt>Next five in</dt><dd>{pad(seconds / 3600)}:{pad((seconds / 60) % 60)}:{pad(seconds % 60)}</dd></div>
}
