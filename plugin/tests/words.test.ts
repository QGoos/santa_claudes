import { expect, test } from 'claude-code/testing'

import {
  closingWord,
  closingWords,
  elfNames,
  hash,
  LONG_TURN_MS,
  longTurnWord,
  pick,
  rewritesSpinner,
  spinnerWord,
  spinnerWords,
  type SpinnerMode,
} from '../hooks/words'

const MODES: readonly SpinnerMode[] = ['requesting', 'responding', 'thinking', 'tool-input', 'tool-use']

test('every mode has words, none with its own ellipsis', () => {
  for (const mode of MODES) {
    expect(spinnerWords[mode].length).toBeGreaterThan(1)
    for (const word of spinnerWords[mode]) {
      expect(/(\.\.\.|…)$/.test(word)).toBe(false)
    }
  }
})

test('a pick is the same for the same seed', () => {
  expect(hash('')).toBe(0x811c9dc5)
  expect(spinnerWord('thinking', 'main|Sauteing')).toBe(spinnerWord('thinking', 'main|Sauteing'))
  expect(spinnerWords.thinking).toContain(spinnerWord('thinking', 'main|Sauteing'))
  expect(() => pick([], 'x')).toThrow('empty')
})

test('picks spread over the list', () => {
  const seen = new Set<string>()
  for (let i = 0; i < 200; i++) {
    seen.add(spinnerWord('tool-use', `turn ${i}`))
  }
  expect(seen.size).toBe(spinnerWords['tool-use'].length)
})

test('the desktop keeps its step words and loses only Working', () => {
  expect(rewritesSpinner('terminal', 'Sauteing')).toBe(true)
  expect(rewritesSpinner('vscode', 'Sauteing')).toBe(true)
  expect(rewritesSpinner('desktop', 'Creating notes.md')).toBe(false)
  expect(rewritesSpinner('desktop', 'Working')).toBe(true)
})

test('a long turn always closes with the long word', () => {
  expect(closingWord(LONG_TURN_MS, 'm1')).toBe(longTurnWord)
  expect(closingWords).toContain(closingWord(3_000, 'm1'))
})

test('twenty-two elves, all different', () => {
  expect(elfNames).toHaveLength(22)
  expect(new Set(elfNames).size).toBe(22)
})
