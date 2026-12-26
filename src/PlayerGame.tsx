import { useEffect, useMemo, useRef, useState } from 'react'
import { CashScene, type Drop } from './CashScene'
import { Dial, Drain, ROUND_SECONDS, useCountdown } from './Countdown'
import { PLAYERS, liveStreak, totalOf } from './daily'
import {
  GUESSES, POINTS, addName, endRound, isPlayerDayDone, mysteriesFor, playerResults, playerShareText, replayPlayerDay, restorePlayerSave, suggest,
  type PlayerSave,
} from './guessPlayer'
import { ModeSwitch, Move, POSITIONS, PhotoCredit, Progress, Ticker, colorsOf, type Mode } from './parts'
import { readSave, reducedMotion, today, writeSave } from './session'
import { loadWhistle, playButton, playClockStart, playFullTime, playKickoff, playPile, playTimeUp, playVerdict, playWrong, stopRound } from './sound'
import { Summary } from './Summary'

const SAVE_KEY = 'deadline-day-player'
const load = (day: number) => restorePlayerSave(readSave(SAVE_KEY), day)
const ignore = () => {}

export function PlayerGame({ onMode }: { onMode: (mode: Mode) => void }) {
  const [save, setSave] = useState(() => load(today()))
  const [phase, setPhase] = useState<'intro' | 'guess' | 'reveal' | 'summary'>(() => (isPlayerDayDone(save) ? 'summary' : 'intro'))
  const [drop, setDrop] = useState<Drop | null>(null)
  const [timedOut, setTimedOut] = useState(false)
  const tag = useRef<HTMLDivElement>(null)

  useEffect(() => { void loadWhistle() }, [])

  // The round is saved the moment it ends, so during the reveal the player on show is the last one saved.
  const index = phase === 'reveal' ? save.rounds.length - 1 : Math.min(save.rounds.length, PLAYERS - 1)
  const transfer = mysteriesFor(save.day)[index]
  const results = useMemo(() => playerResults(save), [save])
  const names = phase === 'reveal' ? save.rounds[index] : save.open
  const score = phase === 'reveal' ? results[index].score : 0
  const streak = liveStreak(save)

  const { left, low } = useCountdown(phase === 'guess' ? save.deadline : null, () => {
    playTimeUp()
    setTimedOut(true)
    settle(endRound(save))
  })

  function update(next: PlayerSave) {
    writeSave(SAVE_KEY, next)
    setSave(next)
  }
  function openRound(from: PlayerSave) {
    const next = mysteriesFor(from.day)[from.rounds.length]
    // Have the photo ready for the second hint.
    new Image().src = next.photo.file
    const still = reducedMotion()
    setTimedOut(false)
    setDrop({ guess: next.feeEurM, fee: next.feeEurM, colors: colorsOf(next.to), still })
    if (!still) playPile(next.feeEurM)
    // A round already under way keeps its clock, even through a refresh.
    update({ ...from, deadline: from.deadline ?? Date.now() + ROUND_SECONDS * 1000 })
    setPhase('guess')
  }
  function begin() {
    playKickoff()
    // The page may have been left open overnight.
    const untouched = !save.rounds.length && save.deadline === null
    openRound(untouched && save.day !== today() ? load(today()) : save)
  }
  function settle(next: PlayerSave) {
    update(next)
    if (next.rounds.length === save.rounds.length) {
      playWrong()
      return
    }
    playVerdict(playerResults(next).at(-1)!.score > 0)
    setPhase('reveal')
  }
  function next() {
    stopRound()
    playButton()
    if (isPlayerDayDone(save)) {
      playFullTime()
      setPhase('summary')
      return
    }
    playClockStart()
    openRound(save)
  }
  function newDay() {
    playButton()
    const fresh = load(today())
    setSave(fresh)
    setPhase(isPlayerDayDone(fresh) ? 'summary' : 'intro')
  }
  function replay() {
    playButton()
    setDrop(null)
    update(replayPlayerDay(save))
    setPhase('intro')
  }

  const modes = <ModeSwitch mode="player" onMode={onMode} />

  if (phase === 'summary')
    return (
      <main className="game finished">
        <Ticker day={save.day} />
        <Summary
          title="Guess the player" day={save.day} results={results} streak={streak} best={save.best} modes={modes}
          text={(url) => playerShareText(save, streak, url)}
          rows={mysteriesFor(save.day).map((t, i) => ({
            transfer: t,
            detail: `€${t.feeEurM}m, ${results[i].score ? `guess ${save.rounds[i].length} of ${GUESSES}` : 'not guessed'}`,
          }))}
          onNewDay={newDay} onReplay={replay}
        />
      </main>
    )

  const started = save.rounds.length > 0 || save.deadline !== null
  const over = phase === 'reveal'
  const about = `${POSITIONS[transfer.position]}, ${transfer.age}`

  return (
    <main className={`game mystery ${low ? 'low' : ''}`}>
      <Ticker day={save.day} />

      {phase === 'intro' ? (
        <section className="intro">
          {modes}
          <h2>{started ? `Player ${index + 1} of ${PLAYERS} is waiting` : 'Who got the move?'}</h2>
          <p>
            {save.deadline !== null
              ? 'The clock kept running while you were away.'
              : started
                ? `You have ${totalOf(results)} points so far.`
                : `You get the fee and the two clubs. Name the player in ${GUESSES} guesses and ${ROUND_SECONDS} seconds. Each miss earns a hint.`}
          </p>
          {streak > 0 && <p className="streak"><b>{streak}</b> day streak{save.last !== save.day && '. Finish today to keep it going.'}</p>}
        </section>
      ) : (
        <div className="clues">
          <Progress index={index} results={results} />
          <section className="card" aria-label="Transfer">
            <div className="portrait">
              {over || names.length >= 2
                ? <img key={transfer.id} className={over ? '' : 'blurred'} src={transfer.photo.file} alt={over ? transfer.player : 'Blurred photo of the player'} />
                : <span aria-hidden="true">?</span>}
            </div>
            <div>
              <h2>{over ? transfer.player : `€${transfer.feeEurM}m`}</h2>
              <p className="facts">
                {over ? `€${transfer.feeEurM}m · ${transfer.season} · ${about}` : transfer.season}
                {!over && names.length > 0 && <strong className="clue"> · {about}</strong>}
              </p>
              <Move transfer={transfer} />
              {over && <PhotoCredit photo={transfer.photo} />}
            </div>
          </section>

          {!over && save.deadline !== null && (
            <div className="answer">
              <Dial left={left} />
              <div>
                <NamePicker key={index} tried={names} onPick={(name) => settle(addName(save, name))} />
                <Drain key={save.deadline} deadline={save.deadline} />
              </div>
            </div>
          )}
          <ol className="tries" aria-label="Guesses">
            {POINTS.map((points, i) => {
              const right = names[i] === transfer.player
              const state = names[i] ? (right ? 'right' : 'miss') : !over && i === names.length ? 'now' : ''
              return (
                <li key={i} className={state}>
                  {names[i] ? <span>{names[i]}<span className="hidden">{right ? ', right' : ', wrong'}</span></span> : `${points} points`}
                </li>
              )
            })}
          </ol>
        </div>
      )}

      <div className="stage">
        <CashScene drop={drop} skipped={false} held={!score} tagRef={tag} onDone={ignore} />
        <div ref={tag} className="tag stamp exact" aria-hidden="true">{names.length > 1 ? 'Got it!' : 'First try!'}</div>
      </div>

      <section className="panel" aria-live="polite">
        {phase === 'intro' && <button type="button" className="main" onClick={begin}>{started ? 'Carry on' : 'Kick off'}</button>}
        {phase === 'guess' && (
          <>
            <button type="button" className="pass" onClick={() => settle(endRound(save))}>Pass</button>
            <p className="hidden">
              {names.length > 0 && `Not ${names.at(-1)}. ${GUESSES - names.length} left. Hint: ${about}.`}
              {low && ' Five seconds left'}
            </p>
          </>
        )}
        {over && (
          <>
            <p className="verdict">{score ? `+${score} points` : `${timedOut ? 'Time’s up! ' : ''}It was ${transfer.player}`}</p>
            <button type="button" className="main" onClick={next}>{isPlayerDayDone(save) ? 'See your total' : 'Next player'}</button>
            <p className="credit"><a href={transfer.feeSource} target="_blank" rel="noreferrer">Fee source</a></p>
          </>
        )}
      </section>
    </main>
  )
}

/** Type part of a name, then tap a match. Only listed players can be guessed, so a typo never costs a guess. */
function NamePicker({ tried, onPick }: { tried: string[]; onPick: (name: string) => void }) {
  const [text, setText] = useState('')
  const [active, setActive] = useState(0)
  const matches = suggest(text, tried)

  function pick(name: string | undefined) {
    if (!name) return
    setText('')
    setActive(0)
    onPick(name)
  }

  return (
    <form className="picker" onSubmit={(e) => { e.preventDefault(); pick(matches[active]) }}>
      <input
        type="text" placeholder="Type a name" aria-label="Player name" role="combobox"
        aria-expanded={matches.length > 0} aria-controls="matches" aria-autocomplete="list"
        aria-activedescendant={matches.length ? `match-${active}` : undefined}
        autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} enterKeyHint="go"
        value={text}
        onChange={(e) => { setText(e.target.value); setActive(0) }}
        onKeyDown={(e) => {
          const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
          if (!step || !matches.length) return
          e.preventDefault()
          setActive((active + step + matches.length) % matches.length)
        }}
      />
      {/* Keeping the press from moving focus leaves the phone keyboard open for the next guess. */}
      <ul id="matches" role="listbox" aria-label="Matching players" onMouseDown={(e) => e.preventDefault()}>
        {matches.map((name, i) => (
          <li key={name} id={`match-${i}`} role="option" aria-selected={i === active} onClick={() => pick(name)}>{name}</li>
        ))}
      </ul>
      {text.trim().length > 2 && !matches.length && <p className="nobody">No player by that name in the game</p>}
    </form>
  )
}
