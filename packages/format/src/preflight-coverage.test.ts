import { describe, expect, test } from 'bun:test'
import {
  appendSlotOversetEntries,
  boundPreflightReport,
  fontMissingEntries,
  PREFLIGHT_CHECKS,
  PREFLIGHT_ISSUES_PER_CHECK,
  PREFLIGHT_PAGES_LIMIT,
  PREFLIGHT_PRESETS,
  PREFLIGHT_SLOTS_LIMIT,
  type PreflightEntry,
  preflightEnabled,
  preflightRefusal,
  resolvePreflightProfile,
} from './preflight.ts'
import { countIndexedRead, preflightEntry as entry } from './preflight-test-helper.ts'
import { reflectCall } from './reflect-call-test-helper.ts'

const facts = {
  pageCount: 1,
  pages: [{ folio: '1', first: 'a', last: 'z' }],
  fits: [{ subject: 'held', group: 'sidebar', values: { size: '9px' } }],

describe('boundPreflightReport', () => {
  test('uses singular and plural slide wording when the counted unit is a slide', () => {
    const singular = boundPreflightReport({ entries: [], facts, coverage: { measured: 0, total: 1 } }, PREFLIGHT_PRESETS.default, {
      unit: 'slide',
    })
    const plural = boundPreflightReport({ entries: [], facts, coverage: { measured: 1, total: 2 } }, PREFLIGHT_PRESETS.default, {
      unit: 'slide',
    })
    expect(singular.issues[0]).toMatchObject({
      subject: 'slides',
      message: 'Preflight measured 0 of 1 slide; a slide that is never laid out cannot be checked. Lay out every slide to clear this.',
    })
    expect(plural.issues[0]).toMatchObject({
      subject: 'slides',
      message: 'Preflight measured 1 of 2 slides; a slide that is never laid out cannot be checked. Lay out every slide to clear this.',
    })
  })

  test('bounds page and slot coverage and defaults missing slot coverage to empty', () => {
    expect(
      boundPreflightReport(
        { entries: [], facts, coverage: { measured: PREFLIGHT_PAGES_LIMIT + 2, total: PREFLIGHT_PAGES_LIMIT + 1 } },
        PREFLIGHT_PRESETS.default,
      ).coverage,
    ).toEqual({
      measured: PREFLIGHT_PAGES_LIMIT,
      total: PREFLIGHT_PAGES_LIMIT,
      slots: { measured: 0, total: 0 },
    })
    expect(boundPreflightReport({ entries: [], facts, coverage: { measured: 2, total: 1 } }, PREFLIGHT_PRESETS.default).coverage).toEqual({
      measured: 1,
      total: 1,
      slots: { measured: 0, total: 0 },
    })
    expect(boundPreflightReport({ entries: [], facts }, PREFLIGHT_PRESETS.default).coverage).toEqual({
      measured: 1,
      total: 1,
      slots: { measured: 0, total: 0 },
    })
    expect(boundPreflightReport({ entries: [], facts, coverage: { measured: -1, total: 2 } }, PREFLIGHT_PRESETS.default).coverage).toEqual({
      measured: 1,
      total: 1,
      slots: { measured: 0, total: 0 },
    })
    expect(
      boundPreflightReport(
        {
          entries: [],
          facts,
          coverage: { measured: 1, total: 1, slots: { measured: PREFLIGHT_SLOTS_LIMIT + 2, total: PREFLIGHT_SLOTS_LIMIT + 1 } },
        },
        PREFLIGHT_PRESETS.default,
      ).coverage.slots,
    ).toEqual({ measured: PREFLIGHT_SLOTS_LIMIT, total: PREFLIGHT_SLOTS_LIMIT })
    expect(
      boundPreflightReport(
        { entries: [], facts, coverage: { measured: 1, total: 1, slots: { measured: -1, total: 2 } } },
        PREFLIGHT_PRESETS.default,
      ).coverage.slots,
    ).toEqual({ measured: 0, total: 0 })
  })

  test('reports coverage issues when slot or page coverage falls short', () => {
    expect(
      boundPreflightReport(
        { entries: [], facts, coverage: { measured: 1, total: 1, slots: { measured: 1, total: 2 } } },
        PREFLIGHT_PRESETS.default,
      ).issues[0],
    ).toMatchObject({ check: 'coverage-incomplete', subject: 'slots', severity: 'warning' })
    expect(boundPreflightReport({ entries: [], facts, coverage: { measured: 1, total: 1 } }, PREFLIGHT_PRESETS.default).status).toBe(
      'clean',
    )
    expect(
      boundPreflightReport({ entries: [], facts, coverage: { measured: 0, total: 1 } }, PREFLIGHT_PRESETS.default).issues[0],
    ).toMatchObject({
      check: 'coverage-incomplete',
      subject: 'pages',
    })
  })

  test('strict preflight turns an unmeasured refuse slot into a slot overset error', () => {
    const entries: PreflightEntry[] = []
    appendSlotOversetEntries({ name: 'unmeasured' }, entries, { refuseKeys: new Set(['name']) })
    const report = boundPreflightReport(
      { entries, facts, coverage: { measured: 1, total: 1, slots: { measured: 0, total: 1 } } },
      PREFLIGHT_PRESETS.strict,
    )
    expect(report).toMatchObject({
      status: 'errors',
      issues: [
        { check: 'slot-overset', subject: 'name', severity: 'error' },
        { check: 'coverage-incomplete', subject: 'slots', severity: 'error' },
      ],
    })
    expect(report.issues[0]?.message).toContain('overflow could not be measured for slots: "name"')
    expect(report.issues[1]).toMatchObject({ check: 'coverage-incomplete', subject: 'slots', severity: 'error' })
    expect(preflightRefusal(report)).toBe(report.issues[0]?.message)
  })

  test('keeps a bounded slot coverage shortfall as an issue', () => {
    expect(
      boundPreflightReport(
        { entries: [], facts, coverage: { measured: 1, total: 1, slots: { measured: 200, total: 240 } } },
        PREFLIGHT_PRESETS.default,
      ),
    ).toMatchObject({
      status: 'warnings',
      coverage: { slots: { measured: 200, total: 240 } },
      issues: [{ check: 'coverage-incomplete', subject: 'slots' }],
    })
  })

  test('an unmeasured state without a refuse mark reports only incomplete coverage', () => {
    const entries: PreflightEntry[] = []
    appendSlotOversetEntries({ name: 'unmeasured' }, entries)
    expect(
      boundPreflightReport(
        { entries, facts, coverage: { measured: 1, total: 1, slots: { measured: 0, total: 1 } } },
        PREFLIGHT_PRESETS.default,
      ),
    ).toMatchObject({
      status: 'warnings',
      issues: [{ check: 'coverage-incomplete', subject: 'slots' }],
    })
  })
})

test('slot overset entries keep one subject and may carry a surface location', () => {
  const entries: PreflightEntry[] = [entry('region-overset')]
  appendSlotOversetEntries({ title: 'overflowed', body: 'fit' }, entries, { location: { folio: '2' } })
  appendSlotOversetEntries({ title: 'overflowed' }, entries, { location: { folio: '3' } })
  expect(entries.at(-1)).toEqual({
    check: 'slot-overset',
    subject: 'title',
    message: 'Slot title is overset; shorten its value or enlarge the slot to clear it.',
    location: { folio: '2' },
  })
  expect(entries).toHaveLength(2)
})

test('font missing entries distinguish failure remedies and collapse repeated faces', () => {
  const unsupplied = { font: 'body', family: 'Body', weight: 700 as const, style: 'italic', reason: 'unsupplied' as const }
  expect(fontMissingEntries([unsupplied, unsupplied, { ...unsupplied, reason: 'unloaded' }], { folio: '2' })).toEqual([
    {
      check: 'font-missing',
      subject: 'Body (weight 700, italic)',
      message: 'Font face Body (weight 700, italic) was not supplied; supply that face to clear it.',
      location: { folio: '2' },
    },
  ])
  expect(fontMissingEntries([{ ...unsupplied, reason: 'unloaded' }])).toEqual([
    {
      check: 'font-missing',
      subject: 'Body (weight 700, italic)',
      message: 'Font face Body (weight 700, italic) did not load in the frame; supply a face file the browser can load to clear it.',
    },
  ])
  expect(fontMissingEntries([{ font: 'body', family: 'Body', weight: [100, 900], reason: 'unsupplied' }])[0]?.subject).toBe(
    'Body (weight 100–900)',
  )
  expect(
    fontMissingEntries([{ font: 'body', family: 'Body', weight: [101, 899], unicodeRange: 'U+05D0-05FF', reason: 'unsupplied' }])[0]
      ?.subject,
  ).toBe('Body (weight 101–899, U+05D0-05FF)')
})
