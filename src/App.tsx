import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import clubs from '../data/clubs.json'
import { CashScene, type Drop } from './CashScene'
import { Dial, Drain, ROUND_SECONDS, useCountdown } from './Countdown'
import { PLAYERS, addBid, dayNumber, isFinished, liveStreak, playersFor, replayDay, restore, resultsOf, totalOf, type Save } from './daily'
import { MAX_GUESS, MIN_GUESS, clampGuess, guessToSlider, judge, sliderToGuess } from './reveal'
import { isMuted, loadWhistle, playButton, playClockStart, playFullTime, playKickoff, playRound, playTick, playTimeUp, setMuted, skipRound, stopRound } from './sound'
import { Summary } from './Summary'

const SAVE_KEY = 'deadline-day'
const FIRST_GUESS = 20
const POSITIONS: Record<string, string> = {
  GK: 'Goalkeeper', CB: 'Centre-back', LB: 'Left-back', RB: 'Right-back', DM: 'Defensive midfielder',
  CM: 'Midfielder', AM: 'Attacking midfielder', LW: 'Left winger', RW: 'Right winger', FW: 'Forward', ST: 'Striker',
}
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Development only: `?day=3` plays that day without touching saved progress. */
const PREVIEW_DAY = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('day')) || null : null

const today = () => PREVIEW_DAY ?? dayNumber(new Date())

function load(day: number): Save {
  if (PREVIEW_DAY) return restore(null, day)
  try { return restore(localStorage.getItem(SAVE_KEY), day) } catch { return restore(null, day) }
}
function store(save: Save) {
  if (PREVIEW_DAY) return
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)) } catch { /* private browsing: play on, unsaved */ }
}

export function App() {
  const [save, setSave] = useState(() => load(today()))
  const [phase, setPhase] = useState<'intro' | 'bid' | 'reveal' | 'summary'>(() => (isFinished(save) ? 'summary' : 'intro'))
  const [guess, setGuess] = useState(FIRST_GUESS)
  const [typed, setTyped] = useState<string | null>(null)
  /** Whether the player has chosen an amount, so a time-out knows if there is a bid to use. */
  const [touched, setTouched] = useState(false)
  const [timedOut, setTimedOut] = useState(false)
  const [drop, setDrop] = useState<Drop | null>(null)
  const [skipped, setSkipped] = useState(false)
  const [done, setDone] = useState(false)
  const [quiet, setQuiet] = useState(isMuted)
  const tag = useRef<HTMLDivElement>(null)
  const finish = useCallback(() => setDone(true), [])

  useEffect(() => { void loadWhistle() }, [])

  // The bid is saved the moment it is made, so during the reveal the player on show is the last one saved.
  const index = phase === 'reveal' ? save.bids.length - 1 : Math.min(save.bids.length, PLAYERS - 1)
  const transfer = playersFor(save.day)[index]
  const result = drop && judge(drop.guess, drop.fee)
  const results = resultsOf(save)
  // Keep the newest score out of the header until its reveal has played.
  const shown = phase === 'reveal' && !done ? results.slice(0, -1) : results
  const streak = liveStreak(save)

  const deadline = phase === 'bid' ? save.deadline : null
  const { left, low } = useCountdown(deadline, () => {
    playTimeUp()
    setTimedOut(true)
    // An amount already chosen still counts; with nothing chosen, there is no bid.
    release(touched ? guess : 0)
  })

  function update(next: Save) {
    store(next)
    setSave(next)
  }
  function openRound(from: Save) {
    setDrop(null)
    setDone(false)
    setTouched(false)
    setTimedOut(false)
    setTyped(null)
    setGuess(FIRST_GUESS)
    // A round already under way keeps its clock, even through a refresh.
    update({ ...from, deadline: from.deadline ?? Date.now() + ROUND_SECONDS * 1000 })
    setPhase('bid')
  }
  function begin() {
    playKickoff()
    // The page may have been left open overnight.
    const untouched = !save.bids.length && save.deadline === null
    openRound(untouched && save.day !== today() ? load(today()) : save)
  }
  function submit() {
    playButton('main')
    release(guess)
  }
  function release(amount: number) {
    const still = reducedMotion()
    setTyped(null)
    setDone(false)
    setSkipped(still)
    update(addBid(save, amount))
    setPhase('reveal')
    playRound(amount, transfer.feeEurM, still)
    setDrop({ guess: amount, fee: transfer.feeEurM, colors: clubs[transfer.to as keyof typeof clubs].colors, still })
  }
  function skip() {
    if (!drop || done || skipped) return
    setSkipped(true)
    skipRound()
  }
  function next() {
    stopRound()
    playButton()
    if (isFinished(save)) {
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
    setPhase(isFinished(fresh) ? 'summary' : 'intro')
  }
  function replay() {
    playButton()
    setDrop(null)
    setDone(false)
    update(replayDay(save))
    setPhase('intro')
  }
  function change(value: number) {
    const amount = clampGuess(value)
    setTyped(null)
    setGuess(amount)
    setTouched(true)
    if (amount !== guess) playTick(guessToSlider(amount))
  }
  function toggleSound() {
    setMuted(!quiet)
    setQuiet(!quiet)
    if (quiet) playButton()
  }

  const ticker = (
    <header className="ticker">
      <h1>Deadline Day <span>#{save.day}</span></h1>
      <button type="button" onClick={toggleSound} aria-pressed={!quiet}>Sound {quiet ? 'off' : 'on'}</button>
    </header>
  )

  if (phase === 'summary') return <main className="game finished">{ticker}<Summary save={save} onNewDay={newDay} onReplay={replay} /></main>

  const started = save.bids.length > 0 || save.deadline !== null

  return (
    <main className={`game ${low ? 'low' : ''}`}>
      {ticker}

      {phase === 'intro' ? (
        <section className="intro">
          <h2>{started ? `Player ${index + 1} of ${PLAYERS} is waiting` : 'Guess the transfer fee'}</h2>
          <p>
            {save.deadline !== null
              ? 'The clock kept running while you were away.'
              : started
                ? `You have ${totalOf(results)} points so far.`
                : `Five players a day, ${ROUND_SECONDS} seconds each. Your bid lands as cash, then you see how close you were.`}
          </p>
          {streak > 0 && <p className="streak"><b>{streak}</b> day streak{save.last !== save.day && '. Finish today to keep it going.'}</p>}
        </section>
      ) : (
        <div>
          <div className="progress">
            <span className="hidden">Player {index + 1} of {PLAYERS}</span>
            <div className="pips" aria-hidden="true">
              {Array.from({ length: PLAYERS }, (_, i) => (
                <i key={i} className={i === index ? 'now' : ''} style={{ '--fill': `${shown[i]?.score ?? 0}%` } as CSSProperties} />
              ))}
            </div>
            <span>{totalOf(shown)} points</span>
          </div>
          <section className="card" aria-label="Transfer">
            <img key={transfer.id} src={transfer.photo.file} alt={transfer.player} />
            <div>
              <h2>{transfer.player}</h2>
              <p className="facts">{POSITIONS[transfer.position]}, {transfer.age} · {transfer.season}</p>
              <p className="move">
                <Club id={transfer.from} /> <span aria-label="to">→</span> <Club id={transfer.to} />
              </p>
              <p className="credit">
                Photo: <a href={transfer.photo.source} target="_blank" rel="noreferrer">{transfer.photo.author}</a>,{' '}
                {transfer.photo.licenceUrl
                  ? <a href={transfer.photo.licenceUrl} target="_blank" rel="noreferrer">{transfer.photo.licence}</a>
                  : transfer.photo.licence}, cropped
              </p>
            </div>
          </section>
        </div>
      )}

      <div className="stage" onPointerDown={skip}>
        <CashScene drop={drop} skipped={skipped} tagRef={tag} onDone={finish} />
        <div ref={tag} className={`tag ${result?.kind ?? ''} ${result?.message ? 'stamp' : ''}`} aria-hidden="true">
          {result?.message}
          {result && result.kind !== 'exact' && <span>€{result.gap}m {result.kind === 'under' ? 'short' : 'over'}</span>}
        </div>
        {drop && !done && <p className="hint">Tap to skip</p>}
      </div>

      <section className="panel" aria-live="polite">
        {phase === 'intro' && <button type="button" className="main" onClick={begin}>{started ? 'Carry on' : 'Kick off'}</button>}
        {phase === 'bid' && (
          <form onSubmit={(e) => { e.preventDefault(); submit() }}>
            <div className="slider">
              <button type="button" aria-label="€1m less" onClick={() => change(guess - 1)}>−</button>
              <input
                type="range" min={0} max={1} step={0.001} aria-label="Bid slider"
                aria-valuetext={`€${guess} million`} value={guessToSlider(guess)}
                onChange={(e) => change(sliderToGuess(Number(e.target.value)))}
              />
              <button type="button" aria-label="€1m more" onClick={() => change(guess + 1)}>+</button>
            </div>
            <p className="range"><span>€{MIN_GUESS}m</span><span>€{MAX_GUESS}m</span></p>
            <div className="answer">
              <Dial left={left} />
              <div>
                <label className="amount">
                  <span>€</span>
                  <input
                    inputMode="numeric" aria-label="Your bid in millions of euros"
                    value={typed ?? guess} style={{ width: `${Math.max(1, String(typed ?? guess).length)}ch` }}
                    onFocus={(e) => e.target.select()}
                    onBlur={() => setTyped(null)}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 3)
                      setTyped(digits)
                      if (digits) {
                        setGuess(clampGuess(Number(digits)))
                        setTouched(true)
                      }
                    }}
                  />
                  <span>m</span>
                </label>
                {save.deadline !== null && <Drain key={save.deadline} deadline={save.deadline} />}
              </div>
              <button className="main">Bid</button>
            </div>
            {low && <p className="hidden">Five seconds left</p>}
          </form>
        )}
        {drop && !done && <p className="falling">{timedOut && 'Time’s up! '}{drop.guess ? `You bid €${drop.guess}m` : 'No bid'}</p>}
        {drop && done && result && (
          <>
            <dl className="result">
              <div><dt>Your bid</dt><dd>{drop.guess ? `€${drop.guess}m` : 'None'}</dd></div>
              <div><dt>Real fee</dt><dd>€{drop.fee}m</dd></div>
              <div className={result.golden ? 'gold' : ''}><dt>Score</dt><dd>{result.score}</dd></div>
            </dl>
            {result.message && <p className="hidden">{result.message}</p>}
            <button type="button" className="main" onClick={next}>{isFinished(save) ? 'See your total' : 'Next player'}</button>
            <p className="credit"><a href={transfer.feeSource} target="_blank" rel="noreferrer">Fee source</a></p>
          </>
        )}
      </section>
    </main>
  )
}

function Club({ id }: { id: string }) {
  const { name, colors } = clubs[id as keyof typeof clubs]
  return (
    <span className="club" style={{ '--a': colors[0], '--b': colors[1] } as CSSProperties}>{name}</span>
  )
}
