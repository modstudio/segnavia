import { expect, test } from 'bun:test'
import { appendSlotOversetEntries, boundPreflightReport, PREFLIGHT_PRESETS, type PreflightEntry, preflightRefusal } from '@segnavia/format'
import { slotMarkCoverage } from './embedded-preflight.ts'
import { mergeSurfacePreflightReports, SurfacePreflightCoordinator, type SurfacePreflightItem } from './surface-preflight.ts'

const facts = { pageCount: 1, pages: [], fits: [] }
const report = (entries: PreflightEntry[] = []) => boundPreflightReport({ entries, facts }, PREFLIGHT_PRESETS.default)
const overset = (subject: string): PreflightEntry => ({ check: 'slot-overset', subject, message: `${subject} is overset` })
const surface = (...keys: string[]): SurfacePreflightItem<string>[] => keys.map((key, index) => ({ key, folio: String(index + 1) }))

function coordinator() {
  const target = new EventTarget()
  const reports: import('@segnavia/format').PreflightReport[] = []
  target.addEventListener('preflight', (event) => reports.push((event as CustomEvent<import('@segnavia/format').PreflightReport>).detail))
  return { coordinator: new SurfacePreflightCoordinator<string>(target), reports }
}

test('receive dispatches a merged report with measured coverage', () => {
  const seen = coordinator()
  seen.coordinator.setSurface(surface('first', 'second'), 'page', true)
  seen.coordinator.receive('second', report())
  expect(seen.reports.at(-1)).toMatchObject({
    status: 'warnings',
    coverage: { measured: 1, total: 2 },
    issues: [{ check: 'coverage-incomplete', subject: 'pages' }],
  })
  seen.coordinator.receive('first', report())
  expect(seen.reports.at(-1)).toMatchObject({ status: 'clean', coverage: { measured: 2, total: 2 } })
})

test('a later report for the same key replaces the earlier report', () => {
  const seen = coordinator()
  seen.coordinator.setSurface(surface('slide'), 'page', true)
  seen.coordinator.receive('slide', report([overset('old')]))
  seen.coordinator.receive('slide', report([overset('new')]))
  expect(seen.reports.at(-1)?.issues.map(({ subject }) => subject)).toEqual(['new'])
  expect(seen.reports.at(-1)?.issues[0]?.location?.folio).toBe('1')
})

test('merged surfaces retain measured and total slot coverage', () => {
  const first = boundPreflightReport(
    { entries: [], facts, coverage: { measured: 1, total: 1, slots: { measured: 1, total: 2 } } },
    PREFLIGHT_PRESETS.default,
  )
  const second = boundPreflightReport(
    { entries: [], facts, coverage: { measured: 1, total: 1, slots: { measured: 2, total: 2 } } },
    PREFLIGHT_PRESETS.default,
  )
  const merged = mergeSurfacePreflightReports(
    new Map([
      ['first', first],
      ['second', second],
    ]),
    surface('first', 'second'),
    'page',
    PREFLIGHT_PRESETS.default,
  )
  expect(merged).toMatchObject({
    status: 'warnings',
    coverage: { slots: { measured: 3, total: 4 } },
    issues: [{ check: 'coverage-incomplete', subject: 'slots' }],
  })
})

test('merged surface slot coverage remains reported above the slot-key message limit', () => {
  const first = boundPreflightReport(
    { entries: [], facts, coverage: { measured: 1, total: 1, slots: { measured: 100, total: 120 } } },
    PREFLIGHT_PRESETS.default,
  )
  const second = boundPreflightReport(
    { entries: [], facts, coverage: { measured: 1, total: 1, slots: { measured: 100, total: 120 } } },
    PREFLIGHT_PRESETS.default,
  )
  expect(
    mergeSurfacePreflightReports(
      new Map([
        ['first', first],
        ['second', second],
      ]),
      surface('first', 'second'),
      'page',
      PREFLIGHT_PRESETS.default,
    ),
  ).toMatchObject({
    status: 'warnings',
    coverage: { slots: { measured: 200, total: 240 } },
    issues: [{ check: 'coverage-incomplete', subject: 'slots' }],
  })
})

test('deck changes keep reports by slide id and drop ids that leave', () => {
  const seen = coordinator()
  seen.coordinator.setSurface(surface('kept', 'removed'), 'page', true)
  seen.coordinator.receive('kept', report([overset('kept')]))
  seen.coordinator.setSurface(surface('added', 'kept'), 'page', true)
  seen.coordinator.receive('added', report([overset('added')]))
  expect(seen.reports.at(-1)?.issues.map(({ subject, location }) => [subject, location?.folio])).toEqual([
    ['added', '1'],
    ['kept', '2'],
  ])
  seen.coordinator.setSurface(surface('added'), 'page', true)
  seen.coordinator.receive('added', report([overset('latest')]))
  expect(seen.reports.at(-1)?.issues.map(({ subject }) => subject)).toEqual(['latest'])
})

test('an invalid profile leaves the current profile and reports intact', () => {
  const seen = coordinator()
  seen.coordinator.setSurface(surface('first', 'second'), 'page', true)
  seen.coordinator.receive('first', report([overset('kept')]))
  expect(() => {
    seen.coordinator.profile = 'unknown' as never
  }).toThrow('unknown')
  seen.coordinator.receive('second', report())
  expect(seen.reports.at(-1)?.issues.map(({ subject }) => subject)).toEqual(['kept'])
  expect(seen.coordinator.profile).toBe('default')
})

test('an off profile ignores received reports', () => {
  const seen = coordinator()
  seen.coordinator.setSurface(surface('slide'), 'page', true)
  seen.coordinator.profile = 'off'
  seen.coordinator.receive('slide', report([overset('ignored')]))
  expect(seen.reports).toEqual([])
})

test('device-shot surface entries appear only when enabled and carry folios', () => {
  const seen = coordinator()
  seen.coordinator.setSurface(surface('first', 'second'), 'slide', true)
  const entries = new Map([['second', [{ check: 'device-shot' as const, subject: 'second:phone', message: 'The phone shot falls back.' }]]])
  seen.coordinator.setEntries(entries)
  expect(seen.reports).toEqual([])
  seen.coordinator.profile = 'strict'
  seen.coordinator.setEntries(entries)
  expect(seen.reports.at(-1)?.issues).toContainEqual(
    expect.objectContaining({ check: 'device-shot', subject: 'second:phone', severity: 'error', location: { folio: '2' } }),
  )
})

test('clearing enabled surface entries dispatches the replacement report', () => {
  const seen = coordinator()
  seen.coordinator.setSurface(surface('slide'), 'slide', true)
  seen.coordinator.profile = 'strict'
  seen.coordinator.setEntries(
    new Map([['slide', [{ check: 'device-shot' as const, subject: 'slide:phone', message: 'The phone shot falls back.' }]]]),
  )
  seen.coordinator.setEntries(new Map())

  expect(seen.reports).toHaveLength(2)
  expect(seen.reports.at(-1)?.issues.filter(({ check }) => check === 'device-shot')).toEqual([])
})

test('reports incomplete coverage after other issues at their profile severity', () => {
  const warned = new Map([['slide', report([overset('warning')])]])
  const slides = surface('slide', 'unmeasured')
  expect(mergeSurfacePreflightReports(warned, slides, 'slide', PREFLIGHT_PRESETS.default)).toMatchObject({
    status: 'warnings',
    issues: [{ check: 'slot-overset' }, { check: 'coverage-incomplete', subject: 'slides', severity: 'warning' }],
  })
  expect(mergeSurfacePreflightReports(warned, slides, 'slide', PREFLIGHT_PRESETS.strict)).toMatchObject({
    status: 'errors',
    issues: [{ check: 'slot-overset' }, { check: 'coverage-incomplete', subject: 'slides', severity: 'error' }],
  })
})

test('merging short page reports computes one coverage issue from the merged counts', () => {
  const short = boundPreflightReport({ entries: [], facts, coverage: { measured: 0, total: 1 } }, PREFLIGHT_PRESETS.default)
  const merged = mergeSurfacePreflightReports(
    new Map([
      ['first', short],
      ['second', short],
    ]),
    surface('first', 'second', 'third'),
    'page',
    PREFLIGHT_PRESETS.default,
  )
  expect(merged.coverage).toMatchObject({ measured: 2, total: 3 })
  expect(merged.issues.filter(({ check }) => check === 'coverage-incomplete')).toEqual([
    {
      check: 'coverage-incomplete',
      subject: 'pages',
      message: 'Preflight measured 2 of 3 pages; a page that is never laid out cannot be checked. Lay out every page to clear this.',
      id: 'coverage-incomplete:pages',
      severity: 'warning',
    },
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
