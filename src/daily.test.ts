import { describe, expect, it } from 'vitest'
import sets from '../data/daily.json'
import transfers from '../data/transfers.json'
import { PLAYERS, addBid, dayNumber, liveStreak, msToMidnight, playersFor, replayDay, restore, resultsOf, shareText, totalOf, type Save } from './daily'

const finish = (save: Save) => Array.from({ length: PLAYERS }).reduce<Save>((s) => addBid(s, 20), save)
const reopen = (save: Save, day: number) => restore(JSON.stringify(save), day)

describe('daily sets', () => {
  it('has five different known players a day, and uses every transfer before repeating', () => {
    for (let day = 1; day <= sets.length; day++) {
      const players = playersFor(day)
      expect(new Set(players.map((t) => t.player)).size).toBe(PLAYERS)
    }
    const used = sets.flat()
    expect(new Set(used).size).toBe(used.length)
    expect(used.every((id) => transfers.some((t) => t.id === id))).toBe(true)
  })
  it('keeps the same player at least five days apart', () => {
    // The first nine sets were fixed before this rule, and dates already shown must not change.
    const FIXED_SETS = 9
    const lastSeen = new Map<string, number>()
    for (let day = 1; day <= sets.length; day++)
      for (const { player } of playersFor(day)) {
        const before = lastSeen.get(player)
        if (before !== undefined && day > FIXED_SETS) expect(day - before, `${player} on days ${before} and ${day}`).toBeGreaterThanOrEqual(5)
        lastSeen.set(player, day)
      }
  })
  it('mixes cheap and expensive fees every day', () => {
    for (let day = 1; day <= sets.length; day++) {
      const fees = playersFor(day).map((t) => t.feeEurM)
      expect(new Set(fees).size, `day ${day}`).toBe(PLAYERS)
      expect(Math.max(...fees) / Math.min(...fees), `day ${day}`).toBeGreaterThan(2)
    }
  })
  it('repeats after the last set and never crashes', () => {
    expect(playersFor(sets.length + 1)).toEqual(playersFor(1))
    expect(playersFor(0)).toHaveLength(PLAYERS)
    expect(playersFor(-30)).toHaveLength(PLAYERS)
  })
})

describe('dates', () => {
  it('changes at local midnight', () => {
    expect(dayNumber(new Date(2026, 11, 26, 0, 0, 1))).toBe(1)
    expect(dayNumber(new Date(2026, 11, 26, 23, 59, 59))).toBe(1)
    expect(dayNumber(new Date(2026, 11, 27))).toBe(2)
    expect(dayNumber(new Date(2027, 6, 1)) - dayNumber(new Date(2027, 5, 30))).toBe(1)
    expect(msToMidnight(new Date(2026, 11, 26, 23, 59, 59))).toBe(1000)
  })
})

describe('streaks', () => {
  it('grows on consecutive days and restarts after a missed one', () => {
    let save = finish(restore(null, 1))
    expect([save.streak, save.best]).toEqual([1, 1])
    save = finish(reopen(save, 2))
    expect([save.streak, save.best]).toEqual([2, 2])
    expect(liveStreak(reopen(save, 3))).toBe(2)
    expect(liveStreak(reopen(save, 4))).toBe(0)
    save = finish(reopen(save, 4))
    expect([save.streak, save.best]).toEqual([1, 2])
  })
  it('does not count an unfinished day', () => {
    const save = addBid(restore(null, 1), 20)
    expect([save.streak, save.last]).toEqual([0, null])
  })
  it('is unchanged by replaying a finished day', () => {
    for (const days of [1, 2, 3]) {
      let save = restore(null, 1)
      for (let day = 1; day <= days; day++) save = finish(reopen(save, day))
      const cleared = replayDay(save)
      expect(cleared.bids).toEqual([])
      const again = finish(cleared)
      expect([again.streak, again.best, again.last]).toEqual([save.streak, save.best, save.last])
    }
  })
  it('ignores a sixth bid', () => {
    const save = finish(restore(null, 1))
    expect(addBid(save, 99)).toBe(save)
  })
})

describe('saved progress', () => {
  it('keeps bids and the running clock today, and clears them tomorrow', () => {
    const save = { ...addBid(restore(null, 1), 20), deadline: 123 }
    expect(reopen(save, 1)).toEqual(save)
    expect(reopen(save, 2)).toMatchObject({ day: 2, bids: [], deadline: null })
  })
  it('starts fresh from damaged data', () => {
    for (const raw of ['', '{', '7', '[]', '{"day":1,"bids":"x"}', '{"day":1,"bids":[-1]}', '{"day":1,"bids":[1,1,1,1,1,1]}'])
      expect(restore(raw, 1)).toMatchObject({ bids: [], streak: 0 })
  })
})

describe('share text', () => {
  it('numbers the scores and shows no names, bids, fees or directions', () => {
    const save = finish(restore(null, 1))
    const results = resultsOf(save)
    const text = shareText(1, results, 3, 'https://example.com')
    expect(text).toContain(`Deadline Day #1: ${totalOf(results)}/500`)
    expect(text.split('\n')).toHaveLength(8)
    expect(text.split('\n').slice(1, 6)).toEqual(results.map((r, i) => `${i + 1}. ${r.score}`))
    expect(text).not.toMatch(/€|⬆|⬇|🎯/u)
    for (const t of playersFor(1)) expect(text).not.toContain(t.player)
  })
})
