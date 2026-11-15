import { describe, expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import { closingWord, longTurnWord, spinnerWord, type SpinnerMode } from '../hooks/words'

const PLUGIN = 'santa-claudes'
const NOV_14 = new Date(2026, 10, 14, 12).getTime() // 41 sleeps till Christmas
const JUL_1 = new Date(2026, 6, 1, 12).getTime()

const spinner = (mode: SpinnerMode, word = 'Sauteing') =>
  ({
    plugin: PLUGIN,
    component: 'Spinner',
    requestId: 'main',
    props: { word, message: null, suffix: '…', mode },
  }) as const

const HINT = {
  plugin: PLUGIN,
  component: 'PromptHint',
  props: { isDraft: false, isWorking: false, hint: '? for shortcuts' },
} as const

const closing = (durationMs: number) =>
  ({
    plugin: PLUGIN,
    component: 'TurnDuration',
    requestId: 'message-1',
    props: { word: 'Baked', durationMs },
  }) as const

/** What a mounted drawing holds, as text to search. */
const drawn = async (ui: { drawn: () => Promise<unknown> }) => JSON.stringify(await ui.drawn())

/**
 * A session started under the plugin, its clock at `now`. The test's
 * `ui.render` hook stands for the engine: it draws the props that reach it,
 * so a test reads what the plugin handed on.
 */
const start = async ($: Engine, on: On, now: number) => {
  mock.clock(on, { now })
  on('command.register', () => ({ value: { command: 'santa' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>{JSON.stringify(e.props)}</Text>
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
}

/** `/santa <args>` typed at the prompt. */
const santa = ($: Engine, args: string) =>
  $.command.run({
    command: 'santa',
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 100 },
  })

describe('the working line', () => {
  test('gets a festive word for what Claude is doing', async ($, on) => {
    await start($, on, NOV_14)
    for (const surface of ['terminal', 'vscode'] as const) {
      for (const mode of ['thinking', 'tool-use', 'responding'] as const) {
        const ui = await $.ui.mount({ ...spinner(mode), surface })
        const text = await drawn(ui)
        expect(text).toContain(spinnerWord(mode, 'main|Sauteing'))
        expect(text.includes('Sauteing')).toBe(false)
        await ui.unmount()
      }
    }
  })

  test('keeps the desktop step words', async ($, on) => {
    await start($, on, NOV_14)
    const step = await $.ui.mount({ ...spinner('tool-use', 'Creating notes.md'), surface: 'desktop' })
    expect(await drawn(step)).toContain('Creating notes.md')
    await step.unmount()

    const idle = await $.ui.mount({ ...spinner('thinking', 'Working'), surface: 'desktop' })
    expect(await drawn(idle)).toContain(spinnerWord('thinking', 'main|Working'))
    await idle.unmount()
  })
})

test('the closing line is festive, and a long turn delivers presents', async ($, on) => {
  await start($, on, NOV_14)
  const short = await $.ui.mount({ ...closing(3_000), surface: 'terminal' })
  expect(await drawn(short)).toContain(closingWord(3_000, 'message-1'))
  await short.unmount()

  const long = await $.ui.mount({ ...closing(200_000), surface: 'terminal' })
  expect(await drawn(long)).toContain(longTurnWord)
  await long.unmount()
})

test('the hint counts the sleeps', async ($, on) => {
  await start($, on, NOV_14)
  const ui = await $.ui.mount({ ...HINT, surface: 'terminal' })
  expect(await drawn(ui)).toContain('41 sleeps till Christmas')
  await ui.unmount()
})

test('charset ascii uses a plain star', { options: { charset: 'ascii' } }, async ($, on) => {
  await start($, on, NOV_14)
  const ui = await $.ui.mount({ ...HINT, surface: 'terminal' })
  expect(await drawn(ui)).toContain('* 41 sleeps till Christmas')
  await ui.unmount()
})

test('/santa off puts it away and /santa on brings it back', async ($, on) => {
  await start($, on, NOV_14)

  const off = await santa($, 'off')
  expect(off.text).toContain('put away')
  const plain = await $.ui.mount({ ...spinner('thinking'), surface: 'terminal' })
  expect(await drawn(plain)).toContain('Sauteing')
  await plain.unmount()

  const back = await santa($, 'on')
  expect(back.text).toContain('is back')
  const festive = await $.ui.mount({ ...spinner('thinking'), surface: 'terminal' })
  expect(await drawn(festive)).toContain(spinnerWord('thinking', 'main|Sauteing'))
  await festive.unmount()
})

test('/santa says what is on', async ($, on) => {
  await start($, on, NOV_14)
  const status = await santa($, '')
  expect(status.text).toContain('santa-claudes is on.')
  expect(status.text).toContain('41 sleeps till Christmas')

  const huh = await santa($, 'blizzard')
  expect(huh.text).toContain('takes on, off, list or workshop')
})

test('out of season it stays out of the way', { options: { season: 'december' } }, async ($, on) => {
  await start($, on, JUL_1)
  const line = await $.ui.mount({ ...spinner('thinking'), surface: 'terminal' })
  expect(await drawn(line)).toContain('Sauteing')
  await line.unmount()

  const hint = await $.ui.mount({ ...HINT, surface: 'terminal' })
  expect((await drawn(hint)).includes('sleeps')).toBe(false)
  await hint.unmount()

  const status = await santa($, '')
  expect(status.text).toContain('resting until Dec 1')
})
