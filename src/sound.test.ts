import { expect, it } from 'vitest'
import { sample } from './sound'

it('thins out thuds but always lands the last bundle', () => {
  expect(sample(0, 5, 26)).toEqual([0, 1, 2, 3, 4])
  const many = sample(0, 250, 26)
  expect(many).toHaveLength(26)
  expect([many[0], many.at(-1)]).toEqual([0, 249])
  expect(sample(20, 40, 12).at(-1)).toBe(39)
  expect(sample(60, 40, 12)).toEqual([])
})
