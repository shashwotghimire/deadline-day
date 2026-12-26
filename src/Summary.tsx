import { useEffect, useState } from 'react'
import { MAX_TOTAL, dayNumber, liveStreak, msToMidnight, playersFor, resultsOf, shareText, totalOf, type Save } from './daily'
import { drawShareCard } from './shareCard'
import { playButton } from './sound'

/** A link is only worth sharing once the game lives somewhere public. */
const LOCAL = /^(127\.|10\.|192\.168\.|\[::1\])|(^|\.)localhost$/.test(location.hostname)
const LINK = LOCAL ? undefined : location.origin + location.pathname

export function Summary({ save, onNewDay, onReplay }: { save: Save; onNewDay: () => void; onReplay: () => void }) {
  const players = playersFor(save.day)
  const results = resultsOf(save)
  const total = totalOf(results)
  const streak = liveStreak(save)
  const text = shareText(save.day, results, streak, LINK)

  const [image, setImage] = useState<{ file: File; url: string } | null>(null)
  const [status, setStatus] = useState('')
  useEffect(() => {
    let url = ''
    let live = true
    void drawShareCard(save.day, resultsOf(save), liveStreak(save)).then((blob) => {
      if (!blob || !live) return
      url = URL.createObjectURL(blob)
      setImage({ url, file: new File([blob], `deadline-day-${save.day}.png`, { type: 'image/png' }) })
    })
    return () => {
      live = false
      URL.revokeObjectURL(url)
    }
  }, [save])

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
      <div className="card-image">
        {image && <img src={image.url} width={1080} height={1080} alt={`Day ${save.day}: ${total} out of ${MAX_TOTAL}`} />}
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
        <div><dt>Best streak</dt><dd>{save.best}</dd></div>
        <NextDay day={save.day} onNewDay={onNewDay} />
      </dl>

      <h2>Today’s five</h2>
      <ol className="five">
        {players.map((t, i) => (
          <li key={t.id}>
            <img src={t.photo.file} alt="" />
            <div>
              <strong>{t.player}</strong>
              <span>Fee €{t.feeEurM}m, {save.bids[i] ? `you bid €${save.bids[i]}m` : 'no bid'}</span>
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
