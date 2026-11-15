import { describe, expect, test } from 'claude-code/testing'

import {
  adventStart,
  asSeason,
  countdown,
  dayOf,
  inSeason,
  sleepsTillChristmas,
  type Day,
} from '../hooks/calendar'

const day = (y: number, m: number, d: number): Day => ({ y, m, d })

describe('the countdown', () => {
  test('counts sleeps to the next Christmas', () => {
    expect(sleepsTillChristmas(day(2026, 11, 14))).toBe(41)
    expect(sleepsTillChristmas(day(2026, 12, 24))).toBe(1)
    expect(sleepsTillChristmas(day(2026, 12, 25))).toBe(0)
    expect(sleepsTillChristmas(day(2026, 12, 26))).toBe(364)
    expect(sleepsTillChristmas(day(2027, 12, 26))).toBe(365) // 2028 is a leap year
    expect(sleepsTillChristmas(day(2026, 1, 1))).toBe(358)
  })

  test('says the special days by name', () => {
    expect(countdown(day(2026, 12, 25), 'unicode')).toBe('❄ Merry Christmas!')
    expect(countdown(day(2026, 12, 24), 'unicode')).toBe('❄ Christmas Eve!')
    expect(countdown(day(2026, 12, 31), 'ascii')).toBe("* New Year's Eve!")
    expect(countdown(day(2027, 1, 1), 'ascii')).toBe('* Happy New Year!')
    expect(countdown(day(2026, 11, 14), 'ascii')).toBe('* 41 sleeps till Christmas')
  })
})

describe('the season', () => {
  test('Advent Sunday falls on the fourth Sunday before Christmas', () => {
    expect(adventStart(2023)).toEqual(day(2023, 12, 3)) // Christmas Eve a Sunday
    expect(adventStart(2025)).toEqual(day(2025, 11, 30))
    expect(adventStart(2026)).toEqual(day(2026, 11, 29))
    expect(adventStart(2027)).toEqual(day(2027, 11, 28))
  })

  test('always is always', () => {
    expect(inSeason(day(2026, 7, 1), 'always')).toBe(true)
  })

  test('december runs Dec 1 to Twelfth Night', () => {
    expect(inSeason(day(2026, 11, 30), 'december')).toBe(false)
    expect(inSeason(day(2026, 12, 1), 'december')).toBe(true)
    expect(inSeason(day(2027, 1, 6), 'december')).toBe(true)
    expect(inSeason(day(2027, 1, 7), 'december')).toBe(false)
  })

  test('advent runs Advent Sunday to Twelfth Night', () => {
    expect(inSeason(day(2026, 11, 28), 'advent')).toBe(false)
    expect(inSeason(day(2026, 11, 29), 'advent')).toBe(true)
    expect(inSeason(day(2027, 1, 6), 'advent')).toBe(true)
    expect(inSeason(day(2027, 6, 1), 'advent')).toBe(false)
  })

  test('an unknown option value is the default', () => {
    expect(asSeason('midsummer')).toBe('always')
    expect(asSeason(undefined)).toBe('always')
    expect(asSeason('advent')).toBe('advent')
  })
})

test('a day is the local calendar day', () => {
  const noon = new Date(2026, 10, 14, 12).getTime()
  expect(dayOf(noon)).toEqual(day(2026, 11, 14))
})
