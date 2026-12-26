import { describe, expect, it } from 'vitest'
import sets from '../data/daily.json'
import transfers from '../data/transfers.json'
import { PLAYERS, playersFor, totalOf } from './daily'
import { addName, endRound, isPlayerDayDone, mysteriesFor, playerResults, playerShareText, restorePlayerSave, suggest, type PlayerSave } from './guessPlayer'

const answer = (save: PlayerSave) => mysteriesFor(save.day)[save.rounds.length].player
const win = (save: PlayerSave) => addName(save, answer(save))
const reopen = (save: PlayerSave, day: number) => restorePlayerSave(JSON.stringify(save), day)

describe('the mystery players', () => {
  it('never share a player with the same day’s fee game', () => {
    for (let day = 1; day <= sets.length; day++) {
      const shown = playersFor(day).map((t) => t.player)
      expect(mysteriesFor(day).filter((t) => shown.includes(t.player)), `day ${day}`).toEqual([])
    }
  })
  it('have clues that fit only one player', () => {
    const clues = new Map<string, string>()
    for (const t of transfers) {
      const clue = [t.from, t.to, t.season, t.feeEurM].join()
      expect(clues.get(clue) ?? t.player, clue).toBe(t.player)
      clues.set(clue, t.player)
    }
  })
})

describe('guessing', () => {
  it('pays 100, 60 and 30, then nothing', () => {
    let save = restorePlayerSave(null, 1)
    save = win(save)
    save = win(addName(save, 'Nobody'))
    save = win(addName(addName(save, 'Nobody'), 'No one'))
    save = addName(addName(addName(save, 'A'), 'B'), 'C')
    save = endRound(addName(save, 'A'))
    expect(playerResults(save).map((r) => r.score)).toEqual([100, 60, 30, 0, 0])
    expect(playerResults(save).map((r) => r.kind)).toEqual(['exact', 'under', 'under', 'under', 'under'])
    expect(isPlayerDayDone(save)).toBe(true)
    expect(addName(save, 'Nobody')).toEqual(save)
    expect(playerShareText(save, 2, 'https://x.y')).toBe(
      'Deadline Day #1, guess the player: 190/500\n🟩⬜⬜\n🟥🟩⬜\n🟥🟥🟩\n🟥🟥🟥\n🟥⬜⬜\n🔥 2 days in a row\nhttps://x.y')
  })
  it('keeps guesses and the clock through a refresh, but not into the next day', () => {
    const save = { ...addName(win(restorePlayerSave(null, 1)), 'Nobody'), deadline: 123 }
    expect(reopen(save, 1)).toEqual(save)
    expect(reopen(save, 2)).toMatchObject({ rounds: [], open: [], deadline: null })
  })
  it('counts streaks over finished days', () => {
    const finish = (save: PlayerSave) => Array.from({ length: PLAYERS }).reduce<PlayerSave>(win, save)
    const first = finish(restorePlayerSave(null, 1))
    expect(totalOf(playerResults(first))).toBe(500)
    expect(finish(reopen(first, 2)).streak).toBe(2)
    expect(finish(reopen(first, 3)).streak).toBe(1)
  })
  it('survives damaged saves', () => {
    for (const raw of ['', '{', '3', '[]', '{"day":1,"rounds":[[1]],"open":[]}', '{"day":1,"rounds":[],"open":["a","b","c"]}'])
      expect(restorePlayerSave(raw, 1)).toMatchObject({ rounds: [], open: [], streak: 0 })
  })
})

describe('name search', () => {
  it('ignores accents, case and hyphens', () => {
    for (const [typed, name] of [['odegaard', 'Martin Ødegaard'], ['MBAP', 'Kylian Mbappé'], ['pierre em', 'Pierre-Emerick Aubameyang'], ['heung', 'Son Heung-min']])
      expect(suggest(typed, [])).toContain(name)
  })
  it('can reach every player by full name', () => {
    for (const { player } of transfers) expect(suggest(player, [])).toContain(player)
  })
  it('waits for two letters and leaves out names already tried', () => {
    expect(suggest('m', [])).toEqual([])
    expect(suggest('odeg', ['Martin Ødegaard'])).toEqual([])
  })
})
