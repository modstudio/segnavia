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
  regions: [],
}

describe('preflight profiles', () => {
  test('resolves presets and fills a partial map with warnings', () => {
    expect(resolvePreflightProfile('strict')).toEqual(PREFLIGHT_PRESETS.strict)
    expect(resolvePreflightProfile({ 'region-overset': 'error' })['furniture-overset']).toBe('warning')
    expect(() => reflectCall(resolvePreflightProfile, undefined, ['other'])).toThrow('unknown')
    expect(() => reflectCall(resolvePreflightProfile, undefined, [{ 'region-overset': 'loud' }])).toThrow('severity')
    expect(() => reflectCall(resolvePreflightProfile, undefined, [{ unknown: 'off' }])).toThrow('unknown')
    expect(() => reflectCall(resolvePreflightProfile, undefined, [1])).toThrow('profile is invalid')
    expect(preflightEnabled(PREFLIGHT_PRESETS.default)).toBe(true)
    expect(preflightEnabled(PREFLIGHT_PRESETS.off)).toBe(false)
    expect(PREFLIGHT_PRESETS.default['hj-violations']).toBe('warning')
    expect(PREFLIGHT_PRESETS.default['device-shot']).toBe('off')
    expect(PREFLIGHT_PRESETS.strict['device-shot']).toBe('error')
    expect(resolvePreflightProfile({ 'hj-violations': 'off' })['hj-violations']).toBe('off')
  })
})

describe('boundPreflightReport', () => {
  test('admits H&J violations and drops them when the profile turns the check off', () => {
    const violation = { check: 'hj-violations', subject: 'body', message: 'Spacing is outside its limits.' } as const
    expect(boundPreflightReport({ entries: [violation], facts }, PREFLIGHT_PRESETS.default).issues).toHaveLength(1)
    expect(boundPreflightReport({ entries: [violation], facts }, resolvePreflightProfile({ 'hj-violations': 'off' })).issues).toEqual([])
  })

  test('applies severities, drops off checks, sorts errors first and derives status', () => {
    const profile = resolvePreflightProfile({ 'region-overset': 'warning', 'furniture-overset': 'error', 'slot-overset': 'off' })
    const report = boundPreflightReport(
      {
        entries: [entry('region-overset'), entry('furniture-overset', 'head'), { ...entry('region-overset'), check: 'slot-overset' }],
        facts,
      },
      profile,
    )
    expect(report.status).toBe('errors')
    expect(report.issues.map(({ id, severity }) => ({ id, severity }))).toEqual([
      { id: 'furniture-overset:head', severity: 'error' },
      { id: 'region-overset:body', severity: 'warning' },
    ])
    expect(preflightRefusal(report)).toBe('Shorten head to clear it.')
  })

  test('caps each check, counts omissions, truncates text, and recomputes untrusted fields', () => {
    const entries = Array.from({ length: PREFLIGHT_ISSUES_PER_CHECK + 2 }, (_, index) => ({
      ...entry('region-overset', `${String(index)}${'s'.repeat(300)}`),
      message: 'm'.repeat(1100),
      location: { folio: 'f'.repeat(40), block: 'b'.repeat(300) },
      id: 'forged',
      severity: 'error',
    }))
    const report = boundPreflightReport({ entries, facts }, PREFLIGHT_PRESETS.default)
    expect(report.issues).toHaveLength(PREFLIGHT_ISSUES_PER_CHECK)
    expect(report.omitted).toEqual({ 'region-overset': 2 })
    expect(report.issues[0]?.subject).toHaveLength(256)
    expect(report.issues[0]?.message).toHaveLength(1024)
    expect(report.issues[0]?.location).toEqual({ folio: 'f'.repeat(32), block: 'b'.repeat(256) })
    expect(report.issues[0]?.severity).toBe('warning')
    expect(report.issues[0]?.id).toBe(`region-overset:0${'s'.repeat(255)}`)
  })

  test('keeps one issue per id without counting duplicates as omitted', () => {
    const duplicate = entry('region-overset')
    const report = boundPreflightReport({ entries: [duplicate, duplicate], facts }, PREFLIGHT_PRESETS.default)
    expect(report.issues).toHaveLength(1)
    expect(report.omitted).toEqual({})
  })

  test('bounds scanning and carries only bounded known omission counts', () => {
    const scanLimit = PREFLIGHT_ISSUES_PER_CHECK * PREFLIGHT_CHECKS.length * 4
    let reads = 0
    const entries = new Proxy(
      Array.from({ length: scanLimit + 20 }, () => entry('region-overset')),
      {
        get(target, property, receiver) {
          countIndexedRead(property, () => reads++)
          const value: unknown = Reflect.get(target, property, receiver)
          return value
        },
      },
    )
    const report = boundPreflightReport(
      {
        entries,
        omitted: { 'region-overset': 9_999, 'furniture-overset': 3, 'slot-overset': -1, unknown: 99 },
        facts: { pageCount: PREFLIGHT_PAGES_LIMIT + 20, pages: [], fits: [] },
      },
      PREFLIGHT_PRESETS.default,
    )
    expect(reads).toBe(scanLimit)
    expect(report.omitted).toEqual({ 'region-overset': 9_999, 'furniture-overset': 3 })
    expect(report.facts.pageCount).toBe(PREFLIGHT_PAGES_LIMIT)
  })

  test('reports clean and warnings and bounds facts', () => {
    expect(boundPreflightReport({ entries: [], facts }, PREFLIGHT_PRESETS.default).status).toBe('clean')
    const report = boundPreflightReport({ entries: [entry('region-overset')], facts }, PREFLIGHT_PRESETS.default)
    expect(report.status).toBe('warnings')
    expect(report.facts).toEqual(facts)
    expect(preflightRefusal(report)).toBeUndefined()
    expect(boundPreflightReport({ entries: [], facts: { pageCount: -1 } }, PREFLIGHT_PRESETS.default).facts).toEqual({
      pageCount: 0,
      pages: [],
      fits: [],
      regions: [],
    })
  })

  test('drops malformed fit facts and bounds their strategy count and text', () => {
    const fits = [
      { values: { size: '10px' } },
      { subject: 'card', group: 'g'.repeat(300), values: { size: '1'.repeat(300), leading: '1.2', tracking: '-.1px', extra: 'drop' } },
    ]
    const report = boundPreflightReport({ entries: [], facts: { pageCount: 0, pages: [], fits } }, PREFLIGHT_PRESETS.default)
    expect(report.facts.fits).toEqual([
      { subject: 'card', group: 'g'.repeat(256), values: { size: '1'.repeat(64), leading: '1.2', tracking: '-.1px' } },
    ])
  })

  test('bounds fill and truncation region facts at the host edge', () => {
    const regions = Array.from({ length: 260 }, (_, index) => ({
      subject: `${String(index)}${'r'.repeat(300)}`,
      fillCount: 20_000,
      droppedPages: 2,
      droppedBlocks: 70,
      droppedIds: Array.from({ length: 60 }, (_, id) => `${String(id)}${'x'.repeat(300)}`),
      droppedTotal: 70,
    }))
    const report = boundPreflightReport({ entries: [], facts: { pageCount: 0, pages: [], fits: [], regions } }, PREFLIGHT_PRESETS.default)
    expect(report.facts.regions).toHaveLength(256)
    expect(report.facts.regions[0]).toMatchObject({ fillCount: 10_000, droppedPages: 2, droppedBlocks: 70, droppedTotal: 70 })
    expect(report.facts.regions[0]?.subject).toHaveLength(256)
    expect(report.facts.regions[0]?.droppedIds).toHaveLength(50)
    expect(report.facts.regions[0]?.droppedIds?.[0]).toHaveLength(256)
  })

  test('reports short coverage as a profile check alongside other issues', () => {
    const pageMessage =
      'Preflight measured 1 of 2 pages; a page that is never laid out cannot be checked. Lay out every page to clear this.'
    const slotMessage =
      'Preflight measured 1 of 3 marked slots; a slot that is never laid out cannot be checked. Lay out every marked slot to clear this.'
    const warned = boundPreflightReport(
      { entries: [entry('region-overset')], facts, coverage: { measured: 1, total: 2 } },
      PREFLIGHT_PRESETS.default,
    )
    expect(warned).toMatchObject({
      status: 'warnings',
      issues: [{ check: 'region-overset' }, { check: 'coverage-incomplete', subject: 'pages' }],
    })
    expect(warned.issues[1]?.message).toBe(pageMessage)

    const shortPages = boundPreflightReport({ entries: [], facts, coverage: { measured: 1, total: 2 } }, PREFLIGHT_PRESETS.strict)
    expect(shortPages.status).toBe('errors')
    expect(preflightRefusal(shortPages)).toBe(pageMessage)

    const shortSlots = boundPreflightReport(
      { entries: [], facts, coverage: { measured: 1, total: 1, slots: { measured: 1, total: 3 } } },
      PREFLIGHT_PRESETS.strict,
    )
    expect(shortSlots.status).toBe('errors')
    expect(preflightRefusal(shortSlots)).toBe(slotMessage)

    expect(
      boundPreflightReport({ entries: [], facts, coverage: { measured: 0, total: 1 } }, PREFLIGHT_PRESETS.default).issues[0]?.message,
    ).toBe('Preflight measured 0 of 1 page; a page that is never laid out cannot be checked. Lay out every page to clear this.')

    expect(
      boundPreflightReport({ entries: [entry('region-overset')], facts, coverage: { measured: 0, total: 1 } }, PREFLIGHT_PRESETS.off),
    ).toMatchObject({
      status: 'clean',
      issues: [],
    })
    expect(boundPreflightReport({ entries: [], facts, coverage: { measured: 1, total: 1 } }, PREFLIGHT_PRESETS.default).issues).toEqual([])
  })

  test('sorts a coverage error before an earlier warning', () => {
    const report = boundPreflightReport(
      {
        entries: [{ check: 'slot-overset', subject: 'name', message: 'Name is overset.' }],
        facts,
        coverage: { measured: 1, total: 2 },
      },
      resolvePreflightProfile({ 'coverage-incomplete': 'error' }),
    )
    expect(report.issues.map(({ check, severity }) => [check, severity])).toEqual([
      ['coverage-incomplete', 'error'],
      ['slot-overset', 'warning'],
    ])
  })

  test('recomputes forged coverage issues from bounded coverage', () => {
    const report = boundPreflightReport(
      {
        entries: [{ check: 'coverage-incomplete', subject: 'forged', message: 'Forged.' }],
        facts,
        coverage: { measured: 1, total: 2 },
      },
      PREFLIGHT_PRESETS.default,
    )
    expect(report.issues).toEqual([
      {
        check: 'coverage-incomplete',
        subject: 'pages',
        message: 'Preflight measured 1 of 2 pages; a page that is never laid out cannot be checked. Lay out every page to clear this.',
        id: 'coverage-incomplete:pages',
        severity: 'warning',
      },
    ])
  })

})
