import { describe, expect, test } from 'bun:test'
import { Plan as SavedPlan } from '@segnavia/format'
import { defined, failedReplay, flowingAt, successfulPlan, successfulReplay } from './layout-test-values.test-helper.ts'
import { block, flow, input, settings } from './paginate-book.test-helper.ts'
import { planBook } from './plan-book.ts'
import { replayPlan, replayPlanSlice, savePlan } from './plan-save.ts'

const numbering = { frontMatter: 'roman-lower' as const, body: 'hebrew' as const }

function planned(measurements: ReturnType<typeof input>) {
  return successfulPlan(planBook(measurements, numbering))
}

function hebrewMeasurements() {
  return input({
    settings: { ...settings, direction: 'rtl' },
    flows: [flow('פרק', 'chapter', [block('text', 'p', 1, 1, 12, 0, { id: 'שָׁלוֹם' })])],
  })
}

function carriedVariable(scope: 'flow' | undefined) {
  return { name: 'topic', value: 'Carried', line: 0, ...(scope === undefined ? {} : { scope }) }
}

describe('saved book plans', () => {
  test('keeps a measured property kind, numeric value and unit in the saved input fingerprint', () => {
    const measurements = input({
      flows: [flow('chapter', 'chapter', [block('text', 'p', 1, 1, 1, 0)])],
      properties: [{ id: 'words', name: '--widest', kind: 'max-content-inline:children', value: 84.25, unit: 'px' }],
    })
    const saved = savePlan(measurements, planned(measurements), numbering)
    const changed = structuredClone(measurements)
    changed.properties[0] = { id: 'words', name: '--widest', kind: 'block', value: 84.25, unit: 'px' }

    expect(replayPlan(measurements, saved, numbering).ok).toBe(true)
    expect(savePlan(changed, planned(changed), numbering).fingerprint).not.toBe(saved.fingerprint)
  })

  test('saves line-index boundaries for pointed Hebrew and round-trips unchanged pages', () => {
    const measurements = hebrewMeasurements()
    const plan = planned(measurements)
    const saved = savePlan(measurements, plan, numbering)

    expect(saved.pages.map((page) => page.start?.line)).toEqual([0, 5, 10])
    expect(saved.pages[0]?.start).toEqual({ flow: 'פרק', block: 0, line: 0, id: 'שָׁלוֹם' })
    expect(SavedPlan.parse(saved)).toEqual(saved)
    const replayed = replayPlan(measurements, saved, numbering)
    expect(replayed).toEqual({
      ok: true,
      plan: {
        version: 9,
        pages: saved.pages,
        folios: saved.folios,
        folioPrints: saved.folioPrints,
        numberingTotals: saved.numberingTotals,
        total: saved.total,
        documentFolios: saved.documentFolios,
        documentTotal: saved.documentTotal,
        recordTotals: saved.recordTotals,
        records: saved.records,
      },
    })
    expect(successfulReplay(replayed).pages).toBe(saved.pages)
  })

  test('refuses the first changed line-box page and names its block', () => {
    const measurements = hebrewMeasurements()
    const saved = savePlan(measurements, planned(measurements), numbering)
    const changed = structuredClone(measurements)
    const chapter = flowingAt(changed, 0)
    const line = defined(chapter.blocks[0]?.lines[6], 'Missing fixture line.')
    line.bottom += 1

    expect(replayPlan(changed, saved, numbering)).toEqual({
      ok: false,
      page: 2,
      refusal: 'page 2 no longer matches the plan: block שָׁלוֹם laid out differently; compute a new plan to clear this refusal',
    })
  })

  test('refuses the page whose saved variable value changed', () => {
    const measurements = input({
      variables: [{ name: 'topic', kind: 'text', from: 'content', pick: 'first' }],
      flows: [
        flow('chapter', 'chapter', [
          block('text', 'p', 1, 1, 12, 0, { id: 'paragraph', variables: [{ name: 'topic', value: 'Before', line: 6 }] }),
        ]),
      ],
    })
    const saved = savePlan(measurements, planned(measurements), numbering)
    const changed = structuredClone(measurements)
    const chapter = flowingAt(changed, 0)
    const setPoint = defined(chapter.blocks[0]?.variables?.[0], 'Missing variable fixture.')
    setPoint.value = 'After'

    expect(replayPlan(changed, saved, numbering)).toEqual({
      ok: false,
      page: 2,
      refusal: 'page 2 no longer matches the plan: variable "topic" resolved differently; compute a new plan to clear this refusal',
    })
  })

  test.each([
    { from: 'content' as const, scope: undefined },
    { from: 'section-title' as const, scope: 'flow' as const },
  ])('round-trips a recto-opening blank after a carried $from variable', ({ from, scope }) => {
    const measurements = input({
      settings,
      variables: [{ name: 'topic', kind: 'text', from, pick: 'start' }],
      flows: [
        flow('one', 'chapter', [
          block('text', 'p', 1, 1, 11, 0, {
            variables: [carriedVariable(scope)],
          }),
        ]),
        flow('two', 'chapter', [block('text', 'p', 2, 1, 1, 0)]),
      ],
    })
    const saved = savePlan(measurements, planned(measurements), numbering)
    expect(saved.pages.find((page) => page.blank)?.variables).toEqual({ 'segnavia:pages-total': 'ה' })
    expect(replayPlan(measurements, saved, numbering)).toMatchObject({ ok: true })
  })

  test('refuses a line appended after the final saved window', () => {
    const measurements = hebrewMeasurements()
    const saved = savePlan(measurements, planned(measurements), numbering)
    const changed = structuredClone(measurements)
    const chapter = flowingAt(changed, 0)
    chapter.blocks[0]?.lines.push({ top: 120, bottom: 130 })

    expect(replayPlan(changed, saved, numbering)).toEqual({
      ok: false,
      page: 3,
      refusal: 'page 3 no longer matches the plan: block שָׁלוֹם laid out differently; compute a new plan to clear this refusal',
    })
  })

  test('replays a flow whose saved baseline already has an unconsumed line', () => {
    const measurements = hebrewMeasurements()
    const plan = planned(measurements)
    const chapter = flowingAt(measurements, 0)
    chapter.blocks[0]?.lines.push({ top: 120, bottom: 130 })
    const saved = savePlan(measurements, plan, numbering)
    expect(replayPlan(measurements, saved, numbering)).toMatchObject({ ok: true })
  })

  test('refuses a note line appended after its final saved fragment', () => {
    const measurements = input({
      geometry: { textHeight: 50, notesGap: 10 },
      flows: [flow('chapter', 'chapter', [block('text', 'p', 1, 1, 2, 0, { footnoteRefs: [{ note: 'note-1', line: 1 }] })])],
      notes: [
        {
          id: 'note-1',
          series: 'footnote',
          lines: Array.from({ length: 6 }, (_, index) => ({ top: index * 10, bottom: (index + 1) * 10 })),
        },
      ],
    })
    const saved = savePlan(measurements, planned(measurements), numbering)
    const changed = structuredClone(measurements)
    changed.notes[0]?.lines.push({ top: 60, bottom: 70 })

    expect(replayPlan(changed, saved, numbering)).toEqual({
      ok: false,
      page: 2,
      refusal: 'page 2 no longer matches the plan: note note-1 laid out differently; compute a new plan to clear this refusal',
    })
  })

  test('refuses changed settings at page one', () => {
    const measurements = hebrewMeasurements()
    const saved = savePlan(measurements, planned(measurements), numbering)
    const changed = { ...measurements, settings: { ...measurements.settings, widows: 3 } }
    expect(replayPlan(changed, saved, numbering)).toEqual({
      ok: false,
      page: 1,
      refusal: "the plan's inputs changed (settings, geometry, breaks or block order); compute a new plan to clear this refusal",
    })
  })

  test('replays and validates only a saved page slice from its present flow', () => {
    const first = flow('one', 'chapter', [block('text', 'p', 1, 1, 2, 0, { id: 'one-block' })])
    const second = flow('two', 'chapter', [block('text', 'p', 2, 1, 2, 0, { id: 'two-block' })])
    const measurements = input({ flows: [first, second] })
    const saved = savePlan(measurements, planned(measurements), numbering)
    const secondPage = saved.pages.findIndex((page) => page.flow === 'two') + 1
    const sliced = input({ flows: [second], settings: { ...settings, direction: 'rtl' } })

    expect(replayPlan(sliced, saved, numbering)).toMatchObject({ ok: false, page: 1 })
    expect(replayPlanSlice(sliced, saved, { first: secondPage, last: secondPage })).toMatchObject({ ok: true })

    const changed = structuredClone(sliced)
    const line = defined(flowingAt(changed, 0).blocks[0]?.lines[0], 'Missing slice line.')
    line.bottom += 1
    expect(replayPlanSlice(changed, saved, { first: secondPage, last: secondPage })).toMatchObject({
      ok: false,
      page: secondPage,
    })
  })

  test('replays a version 9 plan when fresh measurements add line edge owners', () => {
    const measurements = hebrewMeasurements()
    const saved = savePlan(measurements, planned(measurements), numbering)
    const changed = structuredClone(measurements)
    const flow = flowingAt(changed, 0)
    const block = defined(flow.blocks[0], 'Missing first block.')
    block.lineEdgeOwners = block.lines.map(() => ({ first: 'word', last: 'word' }))
    expect(replayPlan(changed, saved, numbering)).toMatchObject({ ok: true })
  })

  test('replays a plan saved with the default-page fingerprint shape', () => {
    const measurements = input({ flows: [flow('legacy', 'chapter', [block('text', 'p', 1, 1, 2, 0, { id: 'paragraph' })])] })
    const saved = SavedPlan.parse({
      version: 9,
      fingerprint: 'fnv1a64:9a6fde523f833732',
      breaks: [],
      pages: [
        {
          kind: 'body',
          number: 1,
          sequence: 'body',
          flow: 'legacy',
          role: 'opener',
          windows: [{ flow: 'legacy', start: 0, end: 20, top: 0, column: 0, columns: 1 }],
          notes: [],
          blank: false,
          sectionOpening: true,
          marks: {},
          variables: {},
          parent: 'segnavia:opener',
          face: 'recto',
          side: 'right',
          start: { flow: 'legacy', block: 0, line: 0, id: 'paragraph' },
          fingerprint: 'fnv1a64:5c462bbfbeba430c',
        },
      ],
      folios: ['א'],
      folioPrints: [true],
      numberingTotals: ['א'],
      total: 'א',
      documentFolios: ['א'],
      documentTotal: 'א',
      recordTotals: {},
      records: {},
    })
    expect(replayPlan(measurements, saved, numbering)).toMatchObject({ ok: true })
  })

  test('names the first page whose section geometry changed', () => {
    const measurements = input({
      flows: [
        flow('one', 'chapter', [block('text', 'p', 1, 1, 2, 0)]),
        { ...flow('two', 'chapter', [block('text', 'p', 2, 1, 2, 0)]), pageGeometry: 'wide' },
      ],
      pageGeometries: { wide: { width: 800, height: 600 } },
    })
    const saved = savePlan(measurements, planned(measurements), numbering)
    expect(replayPlan(measurements, SavedPlan.parse(saved), numbering).ok).toBe(true)
    const changed = structuredClone(measurements)
    const second = defined(changed.flows[1], 'Missing second flow.')
    delete second.pageGeometry
    const secondPage = saved.pages.findIndex((page) => page.flow === 'two') + 1
    expect(replayPlan(changed, saved, numbering)).toEqual({
      ok: false,
      page: secondPage,
      refusal:
        `page ${String(secondPage)} no longer matches the plan: page geometry "wide" became undefined; ` +
        'compute a new plan to clear this refusal',
    })
  })

  test('validates saved starts against fresh measurements at their page', () => {
    const measurements = hebrewMeasurements()
    const saved = savePlan(measurements, planned(measurements), numbering)
    const stale = structuredClone(saved)
    const start = defined(stale.pages[1]?.start, 'Missing saved start.')
    start.block = 4
    const replayed = replayPlan(measurements, stale, numbering)
    expect(replayed.ok).toBe(false)
    const refused = failedReplay(replayed)
    expect(refused.page).toBe(2)
    expect(refused.refusal).toMatch(/pages.1.start.block.*outside flow.*clear this refusal/)
  })

  test('refuses a saved page whose flow is not measured, before the composer selects by it', () => {
    const measurements = hebrewMeasurements()
    const saved = savePlan(measurements, planned(measurements), numbering)
    const forged = structuredClone(saved)
    const page = defined(forged.pages[1], 'Missing saved page.')
    page.flow = 'other"]'

    expect(replayPlan(measurements, forged, numbering)).toEqual({
      ok: false,
      page: 2,
      refusal: 'pages.1.flow names missing flow "other\\"]"; compute a new plan to clear this refusal',
    })
  })

  test('refuses an in-range saved start that no longer begins its page', () => {
    const measurements = hebrewMeasurements()
    const saved = savePlan(measurements, planned(measurements), numbering)
    const stale = structuredClone(saved)
    const start = defined(stale.pages[1]?.start, 'Missing saved start.')
    start.line += 1

    expect(replayPlan(measurements, stale, numbering)).toEqual({
      ok: false,
      page: 2,
      refusal: 'page 2 no longer matches the plan: block שָׁלוֹם laid out differently; compute a new plan to clear this refusal',
    })
  })

  test('records forced break ids and preserves their saved pages', () => {
    const measurements = input({
      flows: [
        flow('chapter', 'chapter', [
          block('text', 'p', 1, 1, 2, 0, { id: 'before' }),
          block('text', 'p', 1, 2, 2, 20, { id: 'forced', breakBefore: true }),
        ]),
      ],
    })
    const plan = planned(measurements)
    const saved = savePlan(measurements, plan, numbering)
    expect(saved.breaks).toEqual(['forced'])
    expect(saved.pages).toHaveLength(2)
    expect(saved.pages[1]?.start?.id).toBe('forced')
    expect(replayPlan(measurements, saved, numbering)).toMatchObject({ ok: true, plan: { pages: saved.pages } })
  })

  test('attributes the next line after a clamped decoration edge to its saved page', () => {
    const first = block('text', 'p', 1, 1, 1, 0, { id: 'before' })
    const next = block('text', 'p', 1, 2, 1, 30, { id: 'next', breakBefore: true })
    first.lines[0] = { top: 0, bottom: 10, decorationBottom: 50 }
    const measurements = input({ flows: [flow('chapter', 'chapter', [first, next])] })
    const plan = planned(measurements)
    const saved = savePlan(measurements, plan, numbering)

    expect(saved.pages.map((page) => page.start)).toEqual([
      { flow: 'chapter', block: 0, line: 0, id: 'before' },
      { flow: 'chapter', block: 1, line: 0, id: 'next' },
    ])
    expect(replayPlan(measurements, saved, numbering)).toMatchObject({ ok: true, plan: { pages: saved.pages } })
  })

  test('omits starts for fixed pages without inventing block identities', () => {
    const measurements = input({ flows: [{ id: 'plates', kind: 'fixed', pages: 2 }] })
    const saved = savePlan(measurements, planned(measurements), numbering)
    expect(saved.pages.map((page) => page.start)).toEqual([undefined, undefined])
    expect(replayPlan(measurements, saved, numbering).ok).toBe(true)
  })
})
