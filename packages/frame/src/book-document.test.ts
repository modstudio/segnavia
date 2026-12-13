import { describe, expect, test } from 'bun:test'
import {
  BOOK_PARENT_NAMES,
  bookFromDocument,
  bookParentPages,
  type boundPreflightReport,
  computeFolios,
  type cssVarInvalidMessage,
  Document,
  PREFLIGHT_PRESETS,
  type preflightRefusal,
  resolveDirection,
  StyleSheet,
} from '@segnavia/format'
import {
  bookView,
  heldPageNumber,
  openerPageIndex,
  pageIndexForTarget,
  parseBookFixture,
  selectParent,
  windowPageIndex,
} from '@segnavia/html'
import { FLOWING_PARENT_RULES, layoutScript, type pageBlockRange } from '@segnavia/layout'
import { bookValueDocument as bookDocument, bookViewDocument, COMPOSER_SCRIPT, PaginatedBookRefusedError } from './book-document.ts'
import { pageScale, spreadSlots } from './book-presentation.ts'
import { flowViewDocument } from './book-view-document.ts'
import { MESSAGE } from './bridge.ts'
import {
  COMPOSE_FAILURE_ATTRIBUTE as BOOK_FAILURE_ATTRIBUTE,
  decideBookMeasurement,
  flowTextArea,
  pixelPhaseOffset,
  type unmeasuredFlows,
} from './composer.ts'
import type { preflightPageFacts } from './composer-dress.ts'
import { expectEmbeddedMarkMeasurement, type EmbeddedMarkMeasurement } from './composer-marks.test-fixture.ts'
import type { forcedPageBreak } from './composer-measure.ts'

const book = parseBookFixture({
  title: 'Book',
  mode: 'paginated',
  lang: 'he',
  page: { paper: 'a5', margin: { blockStart: 12, blockEnd: 12, inlineStart: 15, inlineEnd: 10 } },
  chapters: [{ id: 'chapter-a', title: 'א', html: '<p>טקסט<span data-note="footnote">הערה</span></p>' }],
})

describe('bookDocument', () => {
  test('puts the print preflight seed into composer config only when supplied', () => {
    const configured = bookDocument(book, {
      nonce: 'held',
      profile: PREFLIGHT_PRESETS.strict,
      preflightSeed: [{ check: 'placement-missing', subject: 'cover', message: 'Supply cover.' }],
    })
    expect(configured).toContain('"preflightSeed":[{"check":"placement-missing","subject":"cover","message":"Supply cover."}]')
    expect(bookDocument(book, { nonce: 'held' })).not.toContain('"preflight"')
  })

  test('wires book compose progress into the bridge only when enabled', () => {
    const enabled = bookDocument(book, { nonce: 'held', progress: true, progressCallback: 'reportBookProgress' })
    const disabled = bookDocument(book, { nonce: 'held', progress: false, progressCallback: 'reportBookProgress' })
    expect(enabled).toContain('var progressName="data-segnavia-compose-progress"')
    expect(enabled).toContain('var callback=window["reportBookProgress"]')
    expect(enabled).toContain('attributeFilter:[name,failureName,progressName]')
    expect(disabled).not.toContain('var progressName="data-segnavia-compose-progress"')
    expect(disabled).not.toContain('var callback=window["reportBookProgress"]')
    expect(disabled).not.toContain('attributeFilter:[name,failureName,progressName]')
  })

  test('carries a lowered brand into flow and paginated view sheets', () => {
    const document = Document.parse({
      type: 'document',
      kind: 'book',
      title: 'Book',
      mode: 'paginated',
      page: { paper: 'a5', margin: { blockStart: 12, blockEnd: 12, inlineStart: 15, inlineEnd: 15 } },
      brand: 'house',
      children: [{ type: 'section', title: 'Chapter', children: [{ type: 'flow', html: '<p>Body</p>' }] }],
    })
    const brand = StyleSheet.parse({ css: '.brand-mark{color:rgb(1,2,3)}' })
    const view = bookView(bookFromDocument(document, brand))
    expect(view.brand).toEqual(brand)
    expect(bookViewDocument(view, { nonce: 'held' })).toContain('@layer segnavia.brand{.brand-mark{color:rgb(1,2,3)}}')
    expect(flowViewDocument(view, { nonce: 'held' })).toContain('@layer segnavia.brand{.brand-mark{color:rgb(1,2,3)}}')
  })

  test('builds the book composer config from document and host page ceilings', () => {
    const html = bookDocument(parseBookFixture({ ...book, limits: { pages: 600 } }), { nonce: 'held' })
    expect(html).toContain('"limit":600')
    expect(html).toContain('"refusalSubject":"The book"')
    expect(html).toContain('"outline":{"direction":"rtl"')
    const capped = bookDocument(parseBookFixture({ ...book, limits: { pages: 600 } }), { nonce: 'held', limits: { pages: 300 } })
    expect(capped).toContain('"limit":300')
    expect(capped).toContain("raise the host's limits.pages")
  })

  test('carries declared app faces into the paginated book composer', () => {
    const html = bookDocument(parseBookFixture({ ...book, style: { fonts: { body: { faces: [{ script: 'hebrew' }] } } } }), {
      nonce: 'held',
    })
    expect(html).toContain('"fontLoads":[{"font":"body","unicodeRange":"U+0590-05FF,U+FB1D-FB4F"')
    expect(html.match(/"font":"body"/g)).toHaveLength(1)
  })

  test('joins library and authored definitions in the composer config', () => {
    const html = bookDocument(
      parseBookFixture({
        ...book,
        variables: [{ name: 'topic', kind: 'text', from: 'content' }],
        headTemplates: [{ name: 'topic-head', parts: [{ variable: 'topic' }] }],
      }),
      { nonce: 'held' },
    )
    expect(html).toContain('"name":"segnavia:section-title"')
    expect(html).toContain('"name":"segnavia:running-head"')
    expect(html).toContain('"name":"topic"')
    expect(html).toContain('"name":"topic-head"')
  })

  test('carries document facts for document-reading variables and omits them otherwise', () => {
    const metaBook = parseBookFixture({
      ...book,
      variables: [{ name: 'title', kind: 'meta', field: 'title' }],
    })
    expect(bookDocument(metaBook, { nonce: 'held' })).toContain('"document":{"lang":"he","metadata":{"title":"Book"}}')
    expect(bookDocument(book, { nonce: 'held' })).not.toContain('"document":')
  })

  test('minified embedded composer functions retain their aliases and have no module dependencies (mutation: pass minified function names to embedFunction)', async () => {
    const built = await Bun.build({
      entrypoints: ['virtual:composer-functions'],
      minify: true,
      target: 'browser',
      conditions: ['@segnavia/source'],
      format: 'cjs',
      plugins: [
        {
          name: 'composer-functions',
          setup(builder) {
            builder.onResolve({ filter: /^virtual:composer-functions$/ }, () => ({ path: 'composer-functions', namespace: 'virtual' }))
            builder.onLoad({ filter: /.*/, namespace: 'virtual' }, () => ({
              contents: `import { layoutScript } from ${JSON.stringify(Bun.resolveSync('@segnavia/layout', import.meta.dir))}; import { embeddedComposerFunctions } from ${JSON.stringify(`${import.meta.dir}/composer.ts`)}; import { embeddedComposerTagFunctions } from ${JSON.stringify(`${import.meta.dir}/composer-tags.ts`)}; export const script = layoutScript() + embeddedComposerFunctions() + embeddedComposerTagFunctions();`,
              loader: 'ts',
            }))
          },
        },
      ],
    })
    expect(built.success).toBe(true)
    const bundle = await built.outputs[0]?.text()
    expect(bundle).toBeDefined()
    const script = new Function('module', 'exports', `${bundle};return module.exports.script`)({ exports: {} }, {}) as string
    const embedded = new Function(
      `${script};return {flowTextArea,spreadSlots,pageScale,unmeasuredFlows,decideBookMeasurement,forcedPageBreak,` +
        'fillRegion,fillFurniture,resolveRegionHeads,pageBlockRange,preflightPageFacts,boundPreflightReport,preflightRefusal,' +
        'cssVarInvalidMessage,appendSlotOversetEntries,inlineVarHasFallback,inlineVariablesWithoutFallback,' +
        'markFurnitureInvalidVariables,fontMissingEntries,tagComposerHeadings,addMissingComposerHeadings,stripCloneIds,measureLineEdgeOwners}',
    )() as {
      resolveRegionHeads: (
        templates: { name: string; parts: { variable: string }[]; separator: string; dropEmpty: boolean; collapseEqual: boolean }[],
        variables: Record<string, string>,
        recordSlots: Record<string, string>,
        direction?: string,
        lang?: string,
      ) => Record<string, string>
      flowTextArea: typeof flowTextArea
      spreadSlots: typeof spreadSlots
      pageScale: typeof pageScale
      unmeasuredFlows: typeof unmeasuredFlows
      decideBookMeasurement: typeof decideBookMeasurement
      forcedPageBreak: typeof forcedPageBreak
      pageBlockRange: typeof pageBlockRange
      preflightPageFacts: typeof preflightPageFacts
      boundPreflightReport: typeof boundPreflightReport
      preflightRefusal: typeof preflightRefusal
      cssVarInvalidMessage: typeof cssVarInvalidMessage
      appendSlotOversetEntries: (slots: Record<string, string>, entries: unknown[]) => void
      inlineVarHasFallback: (style: string, start: number) => boolean
      inlineVariablesWithoutFallback: (style: string) => string[]
      markFurnitureInvalidVariables: (root: Element, entries: unknown[], computed: typeof getComputedStyle) => void
      fontMissingEntries: (failures: unknown[]) => unknown[]
      tagComposerHeadings: (root: Document, entries: unknown[]) => void
      addMissingComposerHeadings: (clone: Element, source: Document, rootId: string, opening: boolean, entries: unknown[]) => void
      stripCloneIds: (clone: Element, original: Element, start: number, end: number, origin: number, linesFor: () => unknown[]) => void
      measureLineEdgeOwners: EmbeddedMarkMeasurement
      fillRegion: (html: string, values: { heads: Record<string, string> }) => string
      fillFurniture: (
        root: { innerHTML: string; querySelectorAll: () => never[] },
        html: string,
        heads: Record<string, string>,
        slots: Record<string, string>,
      ) => void
    }
    expect(
      embedded.flowTextArea(FLOWING_PARENT_RULES, {
        [BOOK_PARENT_NAMES.opener]: { width: 100, height: 180 },
        [BOOK_PARENT_NAMES.recto]: { width: 100, height: 160 },
        [BOOK_PARENT_NAMES.verso]: { width: 100, height: 170 },
      }),
    ).toEqual({ width: 100, height: 160 })
    expect(embedded.spreadSlots(4)).toBe(spreadSlots(4))
    expect(embedded.pageScale(300, 200, 2)).toBe(pageScale(300, 200, 2))
    const flows = [{ id: 'chapter-1', sourceBlocks: 1, contentBlocks: 1, measuredLines: 0 }]
    expect(embedded.unmeasuredFlows(flows)).toEqual(['chapter-1'])
    expect(embedded.decideBookMeasurement({ hasLayout: true, flows, plannedPages: 0, visibleElapsedMs: 0 }, 1_000)).toBe('retry')
    expect(embedded.forcedPageBreak('recto')).toBe(true)
    const measuredFlows = [{ id: 'chapter', kind: 'chapter', blocks: [{ id: 'held', lines: [{ top: 0, bottom: 10 }] }] }]
    const pages = [{ flow: 'chapter', windows: [{ flow: 'chapter', start: 0, end: 10 }] }]
    expect(embedded.pageBlockRange(measuredFlows as never, pages[0] as never).first?.id).toBe('held')
    expect(embedded.preflightPageFacts(pages as never, ['1'], measuredFlows as never)).toEqual([
      { folio: '1', first: 'held', last: 'held' },
    ])
    expectEmbeddedMarkMeasurement(embedded.measureLineEdgeOwners)
    const report = embedded.boundPreflightReport(
      { entries: [{ check: 'region-overset', subject: 'held', message: 'shorten it' }], facts: { pageCount: 1, pages: [], fits: [] } },
      PREFLIGHT_PRESETS.strict,
    )
    expect(embedded.preflightRefusal(report)).toBe('shorten it')
    const parent = bookParentPages({ blockStart: 12, blockEnd: 12, inlineStart: 15, inlineEnd: 10 })[0]
    expect(embedded.fillRegion(parent?.regions.head?.html ?? '', { heads: { 'segnavia:running-head': '<bdi>Chapter</bdi>' } })).toBe(
      '<div class="segnavia-running-head"><bdi>Chapter</bdi></div>',
    )
    const root = { innerHTML: '', querySelectorAll: () => [] }
    embedded.fillFurniture(root, parent?.regions.head?.html ?? '', { 'segnavia:running-head': '<bdi>Chapter</bdi>' }, {})
    expect(root.innerHTML).toBe('<div class="segnavia-running-head"><bdi>Chapter</bdi></div>')
    const template = {
      name: 'head',
      parts: [{ variable: 'parasha' }, { variable: 'siman' }],
      separator: ' · ',
      dropEmpty: true,
      collapseEqual: false,
    }
    expect(embedded.resolveRegionHeads([template], { parasha: 'בראשית', siman: 'Mark B' }, {}, 'rtl', 'he')).toEqual({
      head: '<bdi dir="rtl">בראשית</bdi><span dir="rtl"> · </span><bdi dir="rtl">Mark B</bdi>',
    })
  })

  test('embeds the planner, furniture fill and parent-page planner under the bridge nonce', () => {
    const html = bookDocument(book, { nonce: 'held' })
    expect(html.match(/<script nonce="held">/g)?.length).toBeGreaterThanOrEqual(1)
    expect(html).toContain('data-segnavia-galleys')
    expect(html).toContain('data-segnavia-flow="chapter-a"')
    expect(html).toContain('data-segnavia-notes-galley')
    expect(html).toContain('"direction":"rtl"')
    expect(COMPOSER_SCRIPT).toContain(layoutScript())
    expect(COMPOSER_SCRIPT).toContain(selectParent.toString())
    expect(COMPOSER_SCRIPT).toContain(heldPageNumber.toString())
    expect(COMPOSER_SCRIPT).toContain(windowPageIndex.toString())
    expect(COMPOSER_SCRIPT).toContain(openerPageIndex.toString())
    expect(COMPOSER_SCRIPT).toContain(pageIndexForTarget.toString())
    expect(COMPOSER_SCRIPT).toContain(decideBookMeasurement.toString())
    expect(COMPOSER_SCRIPT).toContain('config.breaks||(config.plan&&config.plan.breaks)||[]')
    expect(COMPOSER_SCRIPT).toContain('paginateBook')
    expect(COMPOSER_SCRIPT).toContain('lineInWindow')
    expect(COMPOSER_SCRIPT).toContain(computeFolios.toString())
    expect(COMPOSER_SCRIPT).toContain('fillRegion')
    expect(COMPOSER_SCRIPT).toContain('fillFurniture')
    expect(COMPOSER_SCRIPT).toContain("document.querySelectorAll('script[data-segnavia-plan]')")
    expect(COMPOSER_SCRIPT).toContain('previous[i].remove()')
    expect(COMPOSER_SCRIPT).toContain('parent.textArea')
    expect(COMPOSER_SCRIPT).toContain('sizeFlowGalley(flows[f],area.width,area.height,config.orphans,config.widows)')
    expect(COMPOSER_SCRIPT).toContain("note.style.setProperty('--segnavia-text-height',area.height+'px')")
    expect(COMPOSER_SCRIPT).toContain('data-segnavia-table-header')
    expect(COMPOSER_SCRIPT).toContain('for(var w=0;w<page.windows.length;w++)')
    expect(COMPOSER_SCRIPT).toContain('flowInlineStart')
    expect(COMPOSER_SCRIPT).toContain(resolveDirection.toString())
    expect(COMPOSER_SCRIPT).toContain(
      "fail('page references to '+moved.join(', ')+' would not settle after three additional compositions; shorten the content or reserve fixed space for page references to clear this refusal')",
    )
  })

  test('moves a placed window onto its galley source pixel phase', () => {
    const phases: [number, number][] = [
      [1099.765625, 7993.25],
      [6222.125, 17557.78125],
      [-8.2, 3.7],
    ]
    for (const [source, placed] of phases) {
      const shifted = placed + pixelPhaseOffset(source, placed)
      expect(shifted - Math.floor(shifted)).toBeCloseTo(source - Math.floor(source))
    }
  })

  test('uses a flow width and its shortest text-holding parent height', () => {
    const areas = {
      tall: { width: 120, height: 200 },
      short: { width: 120, height: 150 },
      [BOOK_PARENT_NAMES.opener]: { width: 100, height: 180 },
      [BOOK_PARENT_NAMES.recto]: { width: 100, height: 160 },
      [BOOK_PARENT_NAMES.verso]: { width: 100, height: 170 },
    }

    expect(flowTextArea([{ when: { position: 'sectionFirst' }, parent: 'tall' }, { parent: 'short' }], areas)).toEqual({
      width: 120,
      height: 150,
    })
    expect(flowTextArea(FLOWING_PARENT_RULES, areas)).toEqual({ width: 100, height: 160 })
    expect(flowTextArea(undefined, areas)).toEqual({ width: 100, height: 160 })
  })

  test('refuses a continuous book and a document with issues', () => {
    const continuous = parseBookFixture({ title: 'Book', mode: 'continuous', page: book.page, chapters: book.body })
    expect(() => bookDocument(continuous, { nonce: 'held' })).toThrow(PaginatedBookRefusedError)
    expect(() => bookDocument(continuous, { nonce: 'held' })).toThrow('mode paginated and page')
    const issues = parseBookFixture({
      title: 'Book',
      mode: 'paginated',
      page: book.page,
      chapters: [{ title: 'One', html: '<p><span data-note="footnote">f</span><span data-note="endnote">e</span></p>' }],
      footnotes: { marker: 'arabic' },
      endnotes: { marker: 'arabic' },
    })
    expect(() => bookDocument(issues, { nonce: 'held' })).toThrow('footnote and endnote markers are both arabic')
  })

  test('starts at zero height until the composer marks the root', () => {
    const html = bookDocument(book, { nonce: 'held' })
    expect(html).toContain('html:not([data-segnavia-composed])')
    expect(html).toContain(JSON.stringify(BOOK_FAILURE_ATTRIBUTE))
    expect(html).toContain('book composition failed without a reported reason')
    expect(html).toContain('overflow:clip')
  })

  test('builds a screen document from a paginated view without changing the print document', () => {
    const view = {
      html: '<style>.first-build-style{color:red}</style><main data-segnavia-galleys>Held<style>.second-build-style{color:blue}</style></main>',
      flow: '<style>:where([data-segnavia-flow]){color:green}</style><section id="chapter" data-segnavia-flow="chapter">Flow</section>',
      scripts: 'refuse' as const,
      pagination: {
        paper: { width: 148, height: 210 },
        margin: { blockStart: 12, blockEnd: 12, inlineStart: 15, inlineEnd: 10 },
        columnGap: 4,
        geometries: [
          {
            paper: { width: 148, height: 210 },
            margin: { blockStart: 12, blockEnd: 12, inlineStart: 15, inlineEnd: 10 },
            columns: { count: 1, gap: 4 },
            parents: [],
          },
        ],
        direction: 'rtl' as const,
        numbering: { frontMatter: 'roman-lower' as const, body: 'hebrew' as const, printed: { frontMatter: true, body: true } },
        lineNumbers: { interval: 5, start: 1, restart: 'section' as const, area: 'text' as const, side: 'outer' as const },
        rectoOpenings: false,
        orphans: 2,
        widows: 2,
        parents: [],
        endnotePlacement: 'book' as const,
        contents: { pageNumbers: true, depth: 2 },
        variables: [],
        headTemplates: [],
      },
    }
    const screen = bookViewDocument(view, { nonce: 'held', screen: { spread: true } })
    const flow = flowViewDocument(view, { nonce: 'held' })
    const print = bookViewDocument(view, { nonce: 'held' })
    expect(print).toContain('"lineNumbers":{"interval":5,"start":1,"restart":"section","area":"text","side":"outer","system":"hebrew"}')
    expect(screen).toContain('"presentation":{"spread":true,"reportPlace":true}')
    expect(screen).toContain('<style>.first-build-style{color:red}</style>')
    expect(screen).toContain('<style>.second-build-style{color:blue}</style>')
    expect(screen).not.toContain('<template data-segnavia-flow-build>')
    expect(screen).not.toContain('data-segnavia-flow-view')
    expect(screen).toContain('event.source!==parent')
    expect(screen).toContain(`data.type!=='${MESSAGE.bookLayout}'`)
    expect(screen).toContain('BOOK_LAYOUTS.indexOf(data.layout)<0')
    expect(screen).toContain('data.place!==undefined&&place===undefined')
    expect(screen).toContain(`type:'${MESSAGE.bookPlace}'`)
    expect(screen).toContain(`type:'${MESSAGE.composeFailure}'`)
    expect(screen).toContain('var settleBookPlace=function(key){scalePages();scrollTo(')
    expect(flow).toContain(view.flow)
    expect(flow).not.toContain(view.html)
    expect(flow).toContain('event.source!==parent')
    expect(flow).toContain('BOOK_LAYOUTS.indexOf(data.layout)<0')
    expect(flow).toContain('data.place!==undefined&&place===undefined')
    expect(flow).not.toContain(MESSAGE.composeFailure)
    expect(flow).not.toContain('composeParagraphs(document,document')
    expect(screen).toContain('composeParagraphs(document,document')
    expect(flow).toContain('var settleBookPlace=function(key){scrollTo(')
    expect(print).not.toContain('"presentation"')
    expect(print).not.toContain('<template data-segnavia-flow-build>')
    expect(print).not.toContain(MESSAGE.bookLayout)
    expect(print).not.toContain(MESSAGE.bookPlace)
    expect(print).not.toContain('BOOK_LAYOUTS.indexOf(data.layout)')
  })

  test('places sanitized book CSS between generated fonts and host CSS', () => {
    const view = {
      html: '<main data-segnavia-galleys><p class="lead">Held</p></main>',
      style: { css: '.lead{color:purple;background:url(https://example.test/ink.png)}' },
      scripts: 'refuse' as const,
      pagination: {
        paper: { width: 148, height: 210 },
        margin: { blockStart: 12, blockEnd: 12, inlineStart: 15, inlineEnd: 10 },
        columnGap: 4,
        geometries: [
          {
            paper: { width: 148, height: 210 },
            margin: { blockStart: 12, blockEnd: 12, inlineStart: 15, inlineEnd: 10 },
            columns: { count: 1, gap: 4 },
            parents: [],
          },
        ],
        direction: 'ltr' as const,
        numbering: { frontMatter: 'roman-lower' as const, body: 'arabic' as const, printed: { frontMatter: true, body: true } },
        rectoOpenings: false,
        orphans: 2,
        widows: 2,
        parents: [],
        endnotePlacement: 'book' as const,
        contents: { pageNumbers: true, depth: 2 },
        variables: [],
        headTemplates: [],
      },
    }
    const html = bookViewDocument(view, { nonce: 'held', fontCss: '.lead{color:blue}', css: '.lead{color:green}' })
    expect(html).not.toContain('example.test')
    expect(html.indexOf('.lead{color:blue}')).toBeLessThan(html.indexOf('.lead{color:purple;}'))
    expect(html.indexOf('.lead{color:purple;}')).toBeLessThan(html.indexOf('.lead{color:green}'))
  })
})
