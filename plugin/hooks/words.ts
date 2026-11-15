// What santa-claudes says: the working line's words, the turn's closing word
// and the elves' names. Every pick is a hash of something stable, so a word
// holds steady while its line redraws and needs no state to remember.

export type SpinnerMode = 'requesting' | 'responding' | 'thinking' | 'tool-input' | 'tool-use'

/** The working line's words, by what Claude is doing. The engine adds the ellipsis. */
export const spinnerWords: Readonly<Record<SpinnerMode, readonly string[]>> = {
  thinking: [
    'Checking it twice',
    'Making a list',
    'Consulting the elves',
    'Reading letters to Santa',
    'Pondering by the fire',
    'Santa-clauding',
  ],
  requesting: [
    'Harnessing the reindeer',
    'Warming up the sleigh',
    'Feeding the reindeer',
    'Checking the sky for snow',
  ],
  'tool-input': ['Writing to the North Pole', 'Addressing the tag', 'Licking the stamp'],
  'tool-use': [
    'Hammering in the workshop',
    'Sawing toys',
    'Painting the rocking horse',
    'Testing the toys',
    'Oiling the sleigh runners',
  ],
  responding: [
    'Wrapping',
    'Tying the bow',
    'Stuffing stockings',
    'Dashing through the snow',
    'Decking the halls',
  ],
}

/**
 * The turn's closing word. The engine draws `<word> for 3s`, so each one
 * reads before "for".
 */
export const closingWords: readonly string[] = [
  'Wrapped',
  'Santa-clauded',
  'Sleighed',
  'Jingled',
  'Caroled',
  'Gift-wrapped',
  'Tinseled',
  'Wassailed',
]

/** A turn this long always closes with the long word. */
export const LONG_TURN_MS = 120_000
export const longTurnWord = 'Delivered presents'

/** The elves who take tool calls. Invented for this project. */
export const elfNames: readonly string[] = [
  'Tinsel', 'Nutmeg', 'Pinecone', 'Flurry', 'Sprocket', 'Juniper', 'Bramble', 'Clove',
  'Figgy', 'Mitten', 'Thimble', 'Sprig', 'Gumdrop', 'Pip', 'Quill', 'Crumpet', 'Cinder',
  'Bauble', 'Wick', 'Toffee', 'Fennel', 'Marzipan',
]

/** 32-bit FNV-1a: small, fast and the same everywhere. */
export function hash(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h
}

/** One of `list`, chosen by `seed`. */
export function pick<T>(list: readonly T[], seed: string): T {
  if (list.length === 0) {
    throw new Error('pick from an empty list')
  }
  return list[hash(seed) % list.length] as T
}

/** The festive word for the working line. */
export function spinnerWord(mode: SpinnerMode, seed: string): string {
  return pick(spinnerWords[mode], `${mode}|${seed}`)
}

/**
 * Whether to rewrite the working line's word on `surface`. On the desktop the
 * word says what the step is doing (`Creating notes.md`), which is worth more
 * than tinsel, so only its stand-in `Working` is rewritten there.
 */
export function rewritesSpinner(surface: string, word: string): boolean {
  return surface !== 'desktop' || word === 'Working'
}

/** The closing word for a turn of `durationMs`. */
export function closingWord(durationMs: number, seed: string): string {
  return durationMs >= LONG_TURN_MS ? longTurnWord : pick(closingWords, seed)
}

/** The elf who takes a tool call: the same on its row and at its workshop bench. */
export function elfName(toolUseId: string): string {
  return pick(elfNames, toolUseId)
}

/** The line under a tool row: which elf has it, and how it went. */
export function elfLine(toolUseId: string, isRunning: boolean, isErrored: boolean, charset: 'unicode' | 'ascii'): string {
  const elf = elfName(toolUseId)
  const face = charset === 'ascii' ? '(..)' : '(\u00b7\u00b7)'
  if (isRunning) {
    return `${face} ${elf} is on it`
  }
  return isErrored ? `(@) ${elf} left coal` : `[=] ${elf} wrapped it`
}
