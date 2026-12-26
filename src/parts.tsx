/** Pieces of the screen that both games use. */
import { useState, type CSSProperties } from 'react'
import clubs from '../data/clubs.json'
import { PLAYERS, totalOf, type Result, type Transfer } from './daily'
import { isMuted, playButton, setMuted } from './sound'

export type Mode = 'fee' | 'player'
const MODES: [Mode, string][] = [['fee', 'Guess the fee'], ['player', 'Guess the player']]

export const POSITIONS: Record<string, string> = {
  GK: 'Goalkeeper', CB: 'Centre-back', LB: 'Left-back', RB: 'Right-back', DM: 'Defensive midfielder',
  CM: 'Midfielder', AM: 'Attacking midfielder', LW: 'Left winger', RW: 'Right winger', FW: 'Forward', ST: 'Striker',
}

export const colorsOf = (club: string) => clubs[club as keyof typeof clubs].colors

export function Ticker({ day }: { day: number }) {
  const [quiet, setQuiet] = useState(isMuted)
  function toggle() {
    setMuted(!quiet)
    setQuiet(!quiet)
    if (quiet) playButton()
  }
  return (
    <header className="ticker">
      <h1>Deadline Day <span>#{day}</span></h1>
      <button type="button" onClick={toggle} aria-pressed={!quiet}>Sound {quiet ? 'off' : 'on'}</button>
    </header>
  )
}

export function ModeSwitch({ mode, onMode }: { mode: Mode; onMode: (mode: Mode) => void }) {
  return (
    <nav className="modes" aria-label="Game">
      {MODES.map(([id, name]) => (
        <button key={id} type="button" aria-current={id === mode ? 'page' : undefined} onClick={() => onMode(id)}>{name}</button>
      ))}
    </nav>
  )
}

export function Progress({ index, results }: { index: number; results: Result[] }) {
  return (
    <div className="progress">
      <span className="hidden">Player {index + 1} of {PLAYERS}</span>
      <div className="pips" aria-hidden="true">
        {Array.from({ length: PLAYERS }, (_, i) => (
          <i key={i} className={i === index ? 'now' : ''} style={{ '--fill': `${results[i]?.score ?? 0}%` } as CSSProperties} />
        ))}
      </div>
      <span>{totalOf(results)} points</span>
    </div>
  )
}

export function Move({ transfer }: { transfer: Transfer }) {
  return <p className="move"><Club id={transfer.from} /> <span aria-label="to">→</span> <Club id={transfer.to} /></p>
}

function Club({ id }: { id: string }) {
  const { name, colors } = clubs[id as keyof typeof clubs]
  return (
    <span className="club" style={{ '--a': colors[0], '--b': colors[1] } as CSSProperties}>{name}</span>
  )
}

export function PhotoCredit({ photo }: { photo: Transfer['photo'] }) {
  return (
    <p className="credit">
      Photo: <a href={photo.source} target="_blank" rel="noreferrer">{photo.author}</a>,{' '}
      {photo.licenceUrl
        ? <a href={photo.licenceUrl} target="_blank" rel="noreferrer">{photo.licence}</a>
        : photo.licence}, cropped
    </p>
  )
}
