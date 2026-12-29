import { expect, test } from 'bun:test'
import { appendSlotOversetEntries, boundPreflightReport, PREFLIGHT_PRESETS, type PreflightEntry, preflightRefusal } from '@segnavia/format'
import { pageIndexForTarget } from '@segnavia/layout'
import { composerScript } from './composer.ts'
import { unevenDirectionStacks } from './composer-directions.ts'
import { mergeRegionFact } from './composer-fill-policy.ts'
import {
  appendHjViolationEntries,
  embeddedPreflightFunctions,
  hjViolationFolio,
  hjViolationSubject,
  markFurnitureInvalidVariables,
} from './composer-preflight.ts'
import { embeddedSurfacePreflight, slotMarkCoverage } from './embedded-preflight.ts'

function hjPage(
  overrides: Partial<{
    flow: string
    windows: { flow: string; start: number; end: number }[]
    notes: { id: string; start: number; end: number }[]
  }> = {},
) {
  return {
    blank: false,
    flow: overrides.flow ?? 'body',
    role: 'body' as const,
    sectionOpening: true,
    windows: (overrides.windows ?? []).map((window) => ({ ...window, top: 0, column: 0, columns: 1 })),
    notes: (overrides.notes ?? []).map((note) => ({ ...note, series: 'footnote', whole: false })),
  }
}

test('waits for slot fit before publishing its one report', () => {
  const posted: unknown[] = []
  let fitted: ((slots: Record<string, string>) => void) | undefined
  const complete = new Function(
    'config',
    'planFolios',
    'preflightEntries',
    'preflightFits',
    'fail',
    'window',
    'document',
    'mergeRegionFact',
    'preflightRegions',
    `${embeddedPreflightFunctions()};return completePreflight`,
  )(
    { preflight: PREFLIGHT_PRESETS.default },
    { folios: [] },
    [],
    [],
    () => {},
    { parent: { postMessage: (message: unknown) => posted.push(message) }, segnaviaSlotFit: (done: typeof fitted) => (fitted = done) },
    {
      documentElement: { setAttribute: () => {} },
      querySelectorAll: (selector: string) => (selector === '[data-slot-overflow]' ? [{ getAttribute: () => 'name:refuse' }] : []),
    },
    mergeRegionFact,
    [],
  ) as (plan: unknown, flows: unknown[], done: () => void) => void
  let done = false
  complete({ pages: [] }, [], () => (done = true))
  expect(posted).toEqual([])
  expect(done).toBe(false)
  fitted?.({ name: 'overflowed' })
  expect((posted[0] as { report: { issues: { check: string; subject: string }[] } }).report.issues).toContainEqual(
    expect.objectContaining({ check: 'slot-overset', subject: 'name' }),
  )
  expect(done).toBe(true)
})

test('strict preflight refuses an unmeasured refuse slot', () => {
  const posted: { report?: import('@segnavia/format').PreflightReport }[] = []
  const failures: string[] = []
  const complete = new Function(
    'config',
    'planFolios',
    'preflightEntries',
    'preflightFits',
    'fail',
    'window',
    'document',
    'mergeRegionFact',
    'preflightRegions',
    `${embeddedPreflightFunctions()};return completePreflight`,
  )(
    { preflight: PREFLIGHT_PRESETS.strict },
    { folios: [] },
    [],
    [],
    (reason: string) => failures.push(reason),
    {
      parent: { postMessage: (message: { report?: import('@segnavia/format').PreflightReport }) => posted.push(message) },
      segnaviaSlotFit: (done: (slots: Record<string, string>) => void) => done({ name: 'unmeasured' }),
    },
    {
      documentElement: { setAttribute: () => {} },
      querySelectorAll: (selector: string) => (selector === '[data-slot-overflow]' ? [{ getAttribute: () => 'name:refuse' }] : []),
    },
    mergeRegionFact,
    [],
  ) as (plan: { pages: unknown[] }, flows: unknown[], done: () => void) => void

  complete({ pages: [] }, [], () => {})
  expect(posted[0]?.report).toMatchObject({ status: 'errors', coverage: { slots: { measured: 0, total: 1 } } })
  expect(failures[0]).toContain('overflow could not be measured for slots: "name"')
})

test('measures slot coverage without reporting slot overset when that check is off', () => {
  const posted: { report?: import('@segnavia/format').PreflightReport }[] = []
  const failures: string[] = []
  const profile = { ...PREFLIGHT_PRESETS.default, 'slot-overset': 'off', 'coverage-incomplete': 'error' } as const
  const complete = new Function(
    'config',
    'planFolios',
    'preflightEntries',
    'preflightFits',
    'fail',
    'window',
    'document',
    'mergeRegionFact',
    'preflightRegions',
    `${embeddedPreflightFunctions()};return completePreflight`,
  )(
    { preflight: profile },
    { folios: [] },
    [],
    [],
    (reason: string) => failures.push(reason),
    {
      parent: { postMessage: (message: { report?: import('@segnavia/format').PreflightReport }) => posted.push(message) },
      segnaviaSlotFit: (done: (slots: Record<string, string>) => void) => done({ name: 'unmeasured' }),
    },
    {
      documentElement: { setAttribute: () => {} },
      querySelectorAll: (selector: string) => (selector === '[data-slot-overflow]' ? [{ getAttribute: () => 'name:refuse' }] : []),
    },
    mergeRegionFact,
    [],
  ) as (plan: { pages: unknown[] }, flows: unknown[], done: () => void) => void

  complete({ pages: [] }, [], () => {})
  expect(posted[0]?.report).toMatchObject({
    status: 'errors',
    coverage: { slots: { measured: 0, total: 1 } },
    issues: [{ check: 'coverage-incomplete', subject: 'slots', severity: 'error' }],
  })
  expect(failures).toEqual([
    'Preflight measured 0 of 1 marked slot; a slot that is never laid out cannot be checked. Lay out every marked slot to clear this.',
  ])
})

test('slot preflight coverage counts distinct marked keys and only measured states', () => {
  const mark = (value: string) => ({ getAttribute: () => value })
  const facts = slotMarkCoverage({ name: 'fit', title: 'unmeasured' }, [mark('name:refuse'), mark('name:refuse'), mark('title:shrink:8')])
  expect(facts.coverage).toEqual({ measured: 1, total: 2 })
  expect(facts.refuseKeys).toEqual(new Set(['name']))
})

test('slot mark coverage ignores inherited slot-fit properties', () => {
  const mark = (value: string) => ({ getAttribute: () => value })
  expect(slotMarkCoverage({}, [mark('__proto__:refuse'), mark('constructor:refuse')]).coverage).toEqual({ measured: 0, total: 2 })
})

test('embedded surface preflight reports an unmeasured refuse mark under strict', () => {
  const posted: { report: import('@segnavia/format').PreflightReport }[] = []
  const publish = new Function(
    'post',
    'document',
    'window',
    `${embeddedSurfacePreflight(PREFLIGHT_PRESETS.strict, 'data-report', 'preflight')};return publishSurfacePreflight`,
  )(
    (message: { report: import('@segnavia/format').PreflightReport }) => posted.push(message),
    {
      documentElement: { setAttribute: () => {} },
      querySelectorAll: (selector: string) => (selector === '[data-slot-overflow]' ? [{ getAttribute: () => 'name:refuse' }] : []),
    },
    {},
  ) as (slots: Record<string, string>, failures: unknown[]) => void
  publish({ name: 'unmeasured' }, [])
  expect(posted[0]?.report).toMatchObject({
    status: 'errors',
    coverage: { slots: { measured: 0, total: 1 } },
    issues: [
      { check: 'slot-overset', subject: 'name', severity: 'error' },
      { check: 'coverage-incomplete', subject: 'slots', severity: 'error' },
    ],
  })
})

test('slot overset names its subject and remedy under warning and strict profiles', () => {
  const entries: PreflightEntry[] = []
  appendSlotOversetEntries({ title: 'overflowed', body: 'fit' }, entries)
  const facts = { pageCount: 0, pages: [], fits: [] }
  expect(boundPreflightReport({ entries, facts }, PREFLIGHT_PRESETS.default).issues[0]).toMatchObject({
    check: 'slot-overset',
    subject: 'title',
    severity: 'warning',
  })
  expect(preflightRefusal(boundPreflightReport({ entries, facts }, PREFLIGHT_PRESETS.strict))).toBe(
    'Slot title is overset; shorten its value or enlarge the slot to clear it.',
  )
})

test('checks only no-fallback inline furniture variables and skips computed style when off', () => {
  const elements = [
    { getAttribute: () => 'color:var(--missing)', id: 'missing' },
    { getAttribute: () => 'color:var(--defined)', id: 'defined' },
    { getAttribute: () => 'color:var(--fallback, red)', id: 'fallback' },
  ]
  const entries: PreflightEntry[] = [{ check: 'css-var-invalid', subject: '--missing', message: 'Scanner already found --missing.' }]
  let calls = 0
  markFurnitureInvalidVariables({ querySelectorAll: () => elements } as unknown as Element, entries, ((element: { id: string }) => {
    calls++
    return { getPropertyValue: () => (element.id === 'defined' ? 'blue' : '') }
  }) as unknown as typeof getComputedStyle)
  expect(entries.filter((entry) => entry.subject === '--missing')).toHaveLength(1)
  expect(calls).toBe(2)
  expect(composerScript('{}')).toContain("if(config.preflight['css-var-invalid']!=='off')markFurnitureInvalidVariables")
})

test('embedded custom property messages carry their font remedy', () => {
  const message = new Function(`${embeddedPreflightFunctions()};return cssVarInvalidMessage('--segnavia-font-heading')`)() as string
  expect(message).toBe(
    'Custom property --segnavia-font-heading is invalid; declare font heading in style.fonts and supply it from the font source to clear it.',
  )
})

test('seeds every compose from a fresh copy', () => {
  expect(composerScript('{}')).toContain('preflightEntries=(config.preflightSeed||[]).slice()')
})

test('reports one composed paragraph at the folio showing its worst line', () => {
  const flow = { getAttribute: () => 'body', children: [] as unknown[] }
  const lines = [{ getBoundingClientRect: () => ({ top: 110, bottom: 120 }) }, { getBoundingClientRect: () => ({ top: 210, bottom: 220 }) }]
  const paragraph = {
    getAttribute: (name: string) => (name === 'data-segnavia-id' ? 'paragraph-2' : null),
    closest: () => flow,
    querySelectorAll: () => lines,
  } as unknown as Element
  flow.children.push(paragraph)
  const pages = [hjPage({ windows: [{ flow: 'body', start: 0, end: 150 }] }), hjPage({ windows: [{ flow: 'body', start: 150, end: 300 }] })]
  Object.assign(flow, { getBoundingClientRect: () => ({ top: 10 }) })
  const functions = { linesFor: () => [], indexForTarget: pageIndexForTarget }
  expect(hjViolationFolio(paragraph, 1, pages, ['10', '11'], functions)).toBe('11')

  const entries: PreflightEntry[] = []
  appendHjViolationEntries(
    new Map([
      [paragraph, { spacing: { minimum: 80, desired: 100, maximum: 133 }, violation: { line: 1, ratio: 1.5, wordSpacingPercent: 149.5 } }],
    ]),
    pages,
    ['10', '11'],
    entries,
    functions,
  )
  expect(entries).toHaveLength(1)
  expect(entries[0]).toMatchObject({ check: 'hj-violations', subject: 'paragraph-2', location: { folio: '11' } })
})

test('reports two violating note paragraphs with distinct subjects and their placed folio', () => {
  const note = {
    getAttribute: (name: string) => (name === 'data-segnavia-note' ? 'note-1' : null),
    getBoundingClientRect: () => ({ top: 100 }),
    querySelectorAll: () => paragraphs,
  }
  const paragraph = (top: number) =>
    ({
      getAttribute: () => null,
      closest: (selector: string) => (selector === '[data-segnavia-note]' ? note : null),
      querySelectorAll: () => [{ getBoundingClientRect: () => ({ top, bottom: top + 10 }) }],
    }) as unknown as Element
  const paragraphs = [paragraph(100), paragraph(120)]
  const violation = { spacing: { minimum: 80, desired: 100, maximum: 120 }, violation: { line: 0, ratio: 1.5, wordSpacingPercent: 130 } }
  const entries: PreflightEntry[] = []
  appendHjViolationEntries(
    new Map([
      [paragraphs[0] as Element, violation],
      [paragraphs[1] as Element, violation],
    ]),
    [hjPage({ notes: [{ id: 'note-1', start: 0, end: 2 }] })],
    ['7'],
    entries,
    {
      linesFor: () => [
        { top: 0, bottom: 10 },
        { top: 20, bottom: 30 },
      ],
      indexForTarget: pageIndexForTarget,
    },
  )
  expect(entries.map(({ subject, location }) => ({ subject, location }))).toEqual([
    { subject: 'note note-1 p 1', location: { folio: '7' } },
    { subject: 'note note-1 p 2', location: { folio: '7' } },
  ])
})

test('names nested flow paragraphs by their block and position', () => {
  const flow = { getAttribute: () => 'body', children: [] as Element[] }
  const block = { parentElement: flow, querySelectorAll: () => paragraphs }
  const paragraph = () =>
    ({
      parentElement: block,
      getAttribute: () => null,
      closest: (selector: string) => (selector === '[data-segnavia-flow]' ? flow : null),
    }) as unknown as Element
  const paragraphs = [paragraph(), paragraph()]
  flow.children.push(block as unknown as Element)
  expect(paragraphs.map((held, index) => hjViolationSubject(held, index + 1))).toEqual([
    'body p block 1 paragraph 1',
    'body p block 1 paragraph 2',
  ])
})

test('does not collect H&J entries when the profile turns the check off', () => {
  expect(composerScript(JSON.stringify({ preflight: { ...PREFLIGHT_PRESETS.default, 'hj-violations': 'off' } }))).toContain(
    "if(config.preflight&&config.preflight['hj-violations']!=='off')appendHjViolationEntries",
  )
})

test('balances direction stacks only above the declared height ratio', () => {
  expect(unevenDirectionStacks([20, 40, 30], 2)).toBe(false)
  expect(unevenDirectionStacks([20, 41, 30], 2)).toBe(true)
  expect(unevenDirectionStacks([0, 40], 2)).toBe(true)
  expect(unevenDirectionStacks([0, 0], 2)).toBe(false)
})

test('empty directions block the default profile and respect an explicit override', () => {
  expect(PREFLIGHT_PRESETS.default['empty-direction']).toBe('error')
  expect(PREFLIGHT_PRESETS.off['empty-direction']).toBe('off')
})
