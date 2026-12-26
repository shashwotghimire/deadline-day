/** The rules of Guess the player: three guesses from the fee and the two clubs. */
import transfers from '../data/transfers.json'
import { MAX_TOTAL, PLAYERS, creditDay, playersFor, restoreRun, totalOf, uncreditDay, type Result, type Run, type Transfer } from './daily'

/** What the first, second and third guess are worth. */
export const POINTS = [100, 60, 30]
export const GUESSES = POINTS.length

/**
 * How many days ahead of the fee game this one runs, so neither gives the other away.
 * Changing it changes the players on dates already shown.
 */
const DAYS_AHEAD = 19

export const mysteriesFor = (day: number): Transfer[] => playersFor(day + DAYS_AHEAD)

export interface PlayerSave extends Run {
  /** The names guessed in each finished round. */
  rounds: string[][]
  /** The names guessed so far in the open round. */
  open: string[]
  /** When the open round ends (epoch ms). Kept so a refresh does not reset the clock. */
  deadline: number | null
}

const isNames = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length <= GUESSES && value.every((name) => typeof name === 'string')

export function restorePlayerSave(raw: string | null, day: number): PlayerSave {
  const { run, old } = restoreRun(raw, day)
  const fresh: PlayerSave = { ...run, rounds: [], open: [], deadline: null }
  const { rounds, open, deadline } = old
  const valid = old.day === day && Array.isArray(rounds) && rounds.length <= PLAYERS && rounds.every(isNames) && isNames(open) && open.length < GUESSES
  return valid ? { ...fresh, rounds, open, deadline: typeof deadline === 'number' ? deadline : null } : fresh
}

export const isPlayerDayDone = (save: PlayerSave) => save.rounds.length >= PLAYERS

/** Adds a guess, ending the round if it is right or the last one. */
export function addName(save: PlayerSave, name: string): PlayerSave {
  if (isPlayerDayDone(save)) return save
  const next = { ...save, open: [...save.open, name] }
  const right = name === mysteriesFor(save.day)[save.rounds.length].player
  return right || next.open.length >= GUESSES ? endRound(next) : next
}

/** Ends the round as it stands: the clock ran out, or the player passed. */
export function endRound(save: PlayerSave): PlayerSave {
  if (isPlayerDayDone(save)) return save
  const next = { ...save, rounds: [...save.rounds, save.open], open: [], deadline: null }
  return isPlayerDayDone(next) ? creditDay(next) : next
}

/** Development only. */
export const replayPlayerDay = (save: PlayerSave): PlayerSave => ({ ...uncreditDay(save), rounds: [], open: [], deadline: null })

export function playerResults(save: PlayerSave): Result[] {
  const answers = mysteriesFor(save.day)
  return save.rounds.map((names, i) => {
    const at = names.indexOf(answers[i].player)
    return { score: POINTS[at] ?? 0, kind: at === 0 ? 'exact' : 'under' }
  })
}

/** Red for a miss and green for the answer, with no names. */
export function playerShareText(save: PlayerSave, streak: number, url?: string): string {
  const results = playerResults(save)
  return [
    `Deadline Day #${save.day}, guess the player: ${totalOf(results)}/${MAX_TOTAL}`,
    ...save.rounds.map((names, i) =>
      names.map((_, n) => (results[i].score && n === names.length - 1 ? '🟩' : '🟥')).join('').concat('⬜'.repeat(GUESSES - names.length))),
    ...(streak > 1 ? [`🔥 ${streak} days in a row`] : []),
    ...(url ? [url] : []),
  ].join('\n')
}

/** Lower case with accents and punctuation removed, so "odegaard" finds Ødegaard. */
const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ø/g, 'o').replace(/[^a-z]+/g, ' ').trim()

const NAMES = [...new Set(transfers.map((t) => t.player))].sort().map((name) => ({ name, key: ` ${plain(name)}` }))

/** Players whose name has a word starting with what was typed, leaving out names already tried. */
export function suggest(typed: string, tried: string[], max = 4): string[] {
  const query = plain(typed)
  if (query.length < 2) return []
  return NAMES.filter(({ name, key }) => key.includes(` ${query}`) && !tried.includes(name)).slice(0, max).map(({ name }) => name)
}
