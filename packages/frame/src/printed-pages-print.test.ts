import { afterEach, describe, expect, test } from 'bun:test'
import type { TextDirection } from '@segnavia/format'
import { DEFAULT_PAGE_LIMIT, Imposition, type LimitExceededError, limitRefusal, Page, PX_PER_MM } from '@segnavia/format'
import { resolvePageHtml, resolvePrintedPageHtml } from '@segnavia/html'
import { MESSAGE } from './bridge.ts'
import { sentBy } from './document-token.test-helper.ts'
import { measurePrintedPageCount } from './printed-page-count.ts'
import { printedPagesPrintDocument } from './printed-pages-print.ts'

const identity = Imposition.parse({ paper: 'letter', orientation: 'portrait', columns: 1, rows: 1, cell: { width: 215.9, height: 279.4 } })
const printed = (dir: TextDirection = 'ltr') =>
  resolvePageHtml(
    Page.parse({
      html: '<p>flow</p>',
      dir,
      print: { paper: 'letter' },
      printedPages: {
        parents: [{ name: 'body', margin: { blockStart: 18, blockEnd: 18, inlineStart: 22, inlineEnd: 12 } }],
        parentRules: [{ parent: 'body' }],
      },
    }),
  )

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')
const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')

afterEach(() => {
  if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow)
  else Reflect.deleteProperty(globalThis, 'window')
  if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument)
  else Reflect.deleteProperty(globalThis, 'document')
})

function fakeMeasurement(
  height: number,
  progress?: { pages: number; total: number },
  impostorHeight?: number,
): { styles: { cssText: string }[]; documents: string[]; removed: { count: number } } {
  const styles: { cssText: string }[] = []
  const documents: string[] = []
  const removed = { count: 0 }
  const messages = new EventTarget() as EventTarget & Pick<Window, 'setTimeout' | 'clearTimeout'>
  messages.setTimeout = globalThis.setTimeout.bind(globalThis) as Window['setTimeout']
  messages.clearTimeout = globalThis.clearTimeout.bind(globalThis)
  const body = {
    append: (frame: { contentWindow: object }) => {
      queueMicrotask(() => {
        const dispatch = (data: object) => {
          const event = new MessageEvent('message', { data: sentBy(documents.at(-1) ?? '', data) })
          Object.defineProperty(event, 'source', { value: frame.contentWindow })
          messages.dispatchEvent(event)
        }
        const impostor = new MessageEvent('message', { data: { type: MESSAGE.height, height: impostorHeight } })
        Object.defineProperty(impostor, 'source', { value: frame.contentWindow })
        messages.dispatchEvent(impostor)
        if (progress) dispatch({ type: MESSAGE.composeProgress, ...progress })
        dispatch({ type: MESSAGE.height, height })
      })
    },
  }
  const document = {
    body,
    createElement: () => {
      const style = { cssText: '' }
      styles.push(style)
      return {
        contentWindow: {},
        remove: () => removed.count++,
        setAttribute: () => {},
        style,
        set srcdoc(value: string) {
          documents.push(value)
        },
      }
    },
  }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: messages })
  Object.defineProperty(globalThis, 'document', { configurable: true, value: document })
  return { styles, documents, removed }
}

describe('printedPagesPrintDocument', () => {
  test('refuses identity imposition across differing section papers by the first pair', async () => {
    const mixed = resolvePrintedPageHtml(
      Page.parse({
        print: { paper: 'letter' },
        style: {
          pageGeometries: {
            wide: {
              paper: 'letter',
              orientation: 'landscape',
              margin: { blockStart: 10, blockEnd: 10, inlineStart: 10, inlineEnd: 10 },
            },
          },
        },
        printedPages: {
          parents: [{ name: 'body' }],
          parentRules: [{ parent: 'body' }],
          sections: [
            { id: 'one', pages: [{ html: '<p>One</p>' }] },
            { id: 'two', pageGeometry: 'wide', pages: [{ html: '<p>Two</p>' }] },
          ],
        },
      }),
    )
    await expect(printedPagesPrintDocument([mixed], identity, { deadlineAt: Date.now() + 100 })).rejects.toThrow(
      'page 1 geometry 215.9mm by 279.4mm and page 2 geometry 279.4mm by 215.9mm',
    )
  })

  test('aligns a repeated composed frame trim with corner and interior cell trims', async () => {
    const page = resolvePageHtml(
      Page.parse({
        html: '<p>award</p>',
        print: { paper: { width: 120, height: 120, unit: 'mm' }, bleed: 3 },
        printedPages: { parents: [{ name: 'body' }], parentRules: [{ parent: 'body' }] },
      }),
    )
    fakeMeasurement(120 * PX_PER_MM)
    const imposed = Imposition.parse({
      paper: 'a3',
      columns: 2,
      rows: 2,
      cell: { width: 120, height: 120 },
      gap: { column: 5, row: 5 },
      fill: 'repeat',
    })

    const result = await printedPagesPrintDocument([page], imposed, { deadlineAt: Date.now() + 100, nonce: 'test-nonce' })

    expect(result.sheets).toBe(1)
    expect(result.html.match(/class="placement"/g)).toHaveLength(4)
    expect(result.html.match(/<iframe /g)).toHaveLength(4)
    expect(result.html.match(/sandbox="allow-scripts"/g)).toHaveLength(4)
    expect(result.html).not.toContain('allow-same-origin')
    expect(result.html).toContain('nonce=&quot;test-nonce&quot;')
    expect(result.html.match(/left:-3mm;top:-3mm/g)).toHaveLength(1)
    expect(result.html.match(/left:-0.5mm;top:-0.5mm/g)).toHaveLength(1)
  })

  test('refuses a render-call imposition whose cell differs from printed paper', async () => {
    const mismatched = Imposition.parse({ paper: 'letter', columns: 1, rows: 1, cell: { width: 100, height: 279.4 } })

    await expect(printedPagesPrintDocument([printed()], mismatched, { deadlineAt: Date.now() + 100 })).rejects.toThrow(
      "Page 1 is 215.9 mm × 279.4 mm but the imposition's cell is 100 mm × 279.4 mm.",
    )
  })

  test('refuses a Document imposition together with a render-call imposition', async () => {
    const page = { ...printed(), imposition: identity }

    await expect(printedPagesPrintDocument([page], identity, { deadlineAt: Date.now() + 100 })).rejects.toThrow(
      "The Document already declares an imposition. Remove the render call's imposition, or the Document's.",
    )
  })

  test('uses a Document imposition when the call gives none', async () => {
    const page = resolvePageHtml(
      Page.parse({
        html: '<p>award</p>',
        print: { paper: { width: 120, height: 120, unit: 'mm' } },
        imposition: { paper: 'a3', columns: 2, rows: 2, cell: { width: 120, height: 120 }, fill: 'repeat' },
        printedPages: { parents: [{ name: 'body' }], parentRules: [{ parent: 'body' }] },
      }),
    )
    fakeMeasurement(120 * PX_PER_MM)

    const result = await printedPagesPrintDocument([page], undefined, { deadlineAt: Date.now() + 100 })

    expect(result.html.match(/class="placement"/g)).toHaveLength(4)
    expect(result.paper).toEqual({ width: 297, height: 420 })
  })

  test('keeps printing unimposed when neither source declares an imposition', async () => {
    fakeMeasurement(279.4 * PX_PER_MM)

    const result = await printedPagesPrintDocument([printed()], undefined, { deadlineAt: Date.now() + 100 })

    expect(result.paper).toEqual({ width: 215.9, height: 279.4 })
    expect(result.sheets).toBe(1)
    expect(result.html.match(/class="placement"/g)).toHaveLength(1)
  })

  test('places printed and plain inputs in one composed sequence', async () => {
    const composed = resolvePageHtml(
      Page.parse({
        html: '<p>flow</p>',
        print: { paper: { width: 120, height: 120, unit: 'mm' } },
        printedPages: { parents: [{ name: 'body' }], parentRules: [{ parent: 'body' }] },
      }),
    )
    const plain = resolvePageHtml(Page.parse({ html: '<p>plain</p>', print: { paper: { width: 120, height: 120, unit: 'mm' } } }))
    const sequence = Imposition.parse({ paper: 'a3', columns: 2, rows: 2, cell: { width: 120, height: 120 } })
    fakeMeasurement(2 * 120 * PX_PER_MM, { pages: 2, total: 2 })

    const result = await printedPagesPrintDocument([composed, plain], sequence, { deadlineAt: Date.now() + 100, nonce: 'mixed' })

    expect(result.html.match(/class="placement"/g)).toHaveLength(3)
    expect(result.html.match(/&quot;expectedCount&quot;:2/g)).toHaveLength(2)
    expect(result.html).toContain('&lt;p&gt;plain&lt;/p&gt;')
  })

  test('refuses a measured count above the printed-page limit', async () => {
    fakeMeasurement((DEFAULT_PAGE_LIMIT + 1) * 279.4 * PX_PER_MM)
    const printing = printedPagesPrintDocument([printed()], identity, { deadlineAt: Date.now() + 100 })
    await expect(printing).rejects.toThrow(limitRefusal('pages', DEFAULT_PAGE_LIMIT + 1, DEFAULT_PAGE_LIMIT, { pagesSource: 'default' }))
    await expect(printing).rejects.toMatchObject({
      exceeded: [
        {
          measure: 'pages',
          limit: DEFAULT_PAGE_LIMIT,
          actual: DEFAULT_PAGE_LIMIT + 1,
          message: limitRefusal('pages', DEFAULT_PAGE_LIMIT + 1, DEFAULT_PAGE_LIMIT, { pagesSource: 'default' }),
        },
      ],
    } satisfies Partial<LimitExceededError>)
  })

  test('counts completed mixed-height papers from compose progress', async () => {
    fakeMeasurement(2 * 279.4 * PX_PER_MM, { pages: 3, total: 3 })
    await expect(measurePrintedPageCount(printed(), {}, Date.now() + 100)).resolves.toBe(3)
  })

  test('measures with a saved page list', async () => {
    const { documents } = fakeMeasurement(279.4 * PX_PER_MM)
    const pageList = { version: 1 as const, pages: [{ first: 'word-1', last: 'word-4' }] }

    await measurePrintedPageCount(printed(), { pageList }, Date.now() + 100)

    expect(documents[0]).toContain('"pageList":{"version":1,"pages":[{"first":"word-1","last":"word-4"}]}')
  })

  test('uses a paper-sized viewport for LTR and RTL measuring and printable frames', async () => {
    const { styles } = fakeMeasurement(279.4 * PX_PER_MM)
    const width = Math.ceil(215.9 * PX_PER_MM - 1e-9)
    const height = Math.ceil(279.4 * PX_PER_MM - 1e-9)
    const result = await printedPagesPrintDocument([printed('ltr'), printed('rtl')], identity, { deadlineAt: Date.now() + 100 })
    expect(styles.map((style) => style.cssText)).toEqual([
      expect.stringContaining(`width:${width}px;height:${height}px`),
      expect.stringContaining(`width:${width}px;height:${height}px`),
    ])
    expect(result.html.match(new RegExp(`width:${width}px;height:${height}px;[^"]*border:0;display:block`, 'g'))).toHaveLength(2)
    expect(result.html.match(/&quot;expectedCount&quot;:1/g)).toHaveLength(2)
    expect(result.sheets).toBe(2)
    expect(result.html).not.toContain('width:431.8mm')
    expect(result.html).not.toContain('margin-left:')
  })

  test('carries approved image origins into measuring and composed frames', async () => {
    const { documents } = fakeMeasurement(279.4 * PX_PER_MM)
    const origins = [{ origin: 'https://images.example', kinds: ['image'] as const }]
    const result = await printedPagesPrintDocument([printed()], identity, { deadlineAt: Date.now() + 100, origins })

    expect(documents).toHaveLength(1)
    expect(documents[0]).toMatch(/img-src [^;]*https:\/\/images\.example/)
    expect(result.html).toMatch(/img-src [^;]*https:\/\/images\.example/)
  })

  test('does not carry the host print base CSS into count measurement', async () => {
    const { documents } = fakeMeasurement(279.4 * PX_PER_MM)
    await printedPagesPrintDocument([printed()], identity, {
      deadlineAt: Date.now() + 100,
      baseCss: '.print-host-marker{break-before:page}',
    })

    expect(documents).toHaveLength(1)
    expect(documents[0]).not.toContain('print-host-marker')
  })

  test('a count takes no height from a document that replaced the measured one', async () => {
    fakeMeasurement(2 * 279.4 * PX_PER_MM, undefined, 5 * 279.4 * PX_PER_MM)
    expect(await measurePrintedPageCount(printed(), {}, Date.now() + 100)).toBe(2)
  })

  test('an aborted count measurement removes its hidden frame and rejects with the abort reason', async () => {
    const { removed } = fakeMeasurement(279.4 * PX_PER_MM)
    const controller = new AbortController()
    const reason = new Error('superseded load')
    const measurement = measurePrintedPageCount(printed(), { signal: controller.signal }, Date.now() + 100)

    controller.abort(reason)

    const rejection = measurement.then(
      () => undefined,
      (error: unknown) => error,
    )
    expect(await rejection).toBe(reason)
    expect(removed.count).toBe(1)
  })
})
