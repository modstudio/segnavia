import { describe, expect, test } from 'bun:test'
import { isRecord } from './closed-object.ts'
import { computeFolios, computeNumberingRuns, folioScript, type Numbering, sequenceFolios } from './folio.ts'
import { numberingScript } from './numbering.ts'

const arabic: Numbering = { system: 'arabic', start: 1, restart: false, counted: true, printed: true }

function evaluateScript(source: string): unknown {
  return new Function('source', 'return eval(source)')(source)
}

function embeddedFolioFunctions(source: string) {
  const value = evaluateScript(source)
  if (!isRecord(value)) throw new Error('the folio script needs to return an object')
  const embeddedComputeFolios = value['computeFolios']
  const embeddedComputeNumberingRuns = value['computeNumberingRuns']
  const embeddedSequenceFolios = value['sequenceFolios']
  if (
    typeof embeddedComputeFolios !== 'function' ||
    typeof embeddedComputeNumberingRuns !== 'function' ||
    typeof embeddedSequenceFolios !== 'function'
  )
    throw new Error('the folio script needs to return its three functions')
  return {
    computeFolios: (...args: Parameters<typeof computeFolios>): unknown => Reflect.apply(embeddedComputeFolios, undefined, args),
    computeNumberingRuns: (...args: Parameters<typeof computeNumberingRuns>): unknown =>
      Reflect.apply(embeddedComputeNumberingRuns, undefined, args),
    sequenceFolios: (...args: Parameters<typeof sequenceFolios>): unknown => Reflect.apply(embeddedSequenceFolios, undefined, args),
  }
}

function recordResult(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) throw new Error('the embedded numbering runs need an object result')
  return value
}

function stringResult(value: unknown): string {
  if (typeof value !== 'string') throw new Error('the built folio module needs to export a script')
  return value
}

describe('folio computation', () => {
  test('restarts a sequence at its configured start', () => {
    expect(
      computeFolios([
        { numbering: arabic },
        { numbering: arabic },
        { numbering: { ...arabic, start: 8, restart: true } },
        { numbering: arabic },
      ]),
    ).toEqual([
      { number: 1, text: '1', printed: true },
      { number: 2, text: '2', printed: true },
      { number: 8, text: '8', printed: true },
      { number: 9, text: '9', printed: true },
    ])
  })

  test('uncounted pages have no folio and do not advance the sequence', () => {
    expect(computeFolios([{ numbering: arabic }, { numbering: { ...arabic, counted: false } }, { numbering: arabic }])).toEqual([
      { number: 1, text: '1', printed: true },
      null,
      { number: 2, text: '2', printed: true },
    ])
  })

  test('counts an unprinted folio without dropping its number or text', () => {
    expect(computeFolios([{ numbering: { ...arabic, printed: false } }, { numbering: arabic }])).toEqual([
      { number: 1, text: '1', printed: false },
      { number: 2, text: '2', printed: true },
    ])
  })

  test('starts at a value other than one', () => {
    expect(computeFolios([{ numbering: { ...arabic, start: 4 } }, { numbering: arabic }])).toEqual([
      { number: 4, text: '4', printed: true },
      { number: 5, text: '5', printed: true },
    ])
  })

  test('front matter can use a different system from a restarted body', () => {
    expect(
      computeFolios([
        { numbering: { ...arabic, system: 'roman-lower' } },
        { numbering: { ...arabic, system: 'roman-lower' } },
        { numbering: { ...arabic, system: 'hebrew', restart: true } },
        { numbering: { ...arabic, system: 'hebrew' } },
      ]),
    ).toEqual([
      { number: 1, text: 'i', printed: true },
      { number: 2, text: 'ii', printed: true },
      { number: 1, text: 'א', printed: true },
      { number: 2, text: 'ב', printed: true },
    ])
  })

  test('uses the traditional letter order for Hebrew fifteen and sixteen', () => {
    expect(
      computeFolios([{ numbering: { ...arabic, system: 'hebrew', start: 15 } }, { numbering: { ...arabic, system: 'hebrew' } }]),
    ).toEqual([
      { number: 15, text: 'טו', printed: true },
      { number: 16, text: 'טז', printed: true },
    ])
  })

  test('totals each numbering run with its last counted folio', () => {
    expect(
      computeNumberingRuns([
        { numbering: arabic },
        { numbering: arabic },
        { numbering: { ...arabic, start: 1, restart: true } },
        { numbering: arabic },
        { numbering: { ...arabic, counted: false } },
      ]),
    ).toMatchObject({ runIndexes: [0, 0, 1, 1, 1], totals: ['2', '2'] })
  })

  test('keeps an uncounted-only run empty and formats Hebrew run totals', () => {
    expect(
      computeNumberingRuns([
        { numbering: { ...arabic, counted: false } },
        { numbering: { ...arabic, system: 'hebrew', start: 15, restart: true } },
        { numbering: { ...arabic, system: 'hebrew' } },
      ]),
    ).toMatchObject({ runIndexes: [0, 1, 1], totals: ['', 'טז'] })
  })

  test('builds a counted sequence in one number system', () => {
    expect(sequenceFolios(3, 'roman-upper')).toEqual([
      { number: 1, text: 'I', printed: true },
      { number: 2, text: 'II', printed: true },
      { number: 3, text: 'III', printed: true },
    ])
  })

  test('embeds the same folio computation in a script', () => {
    const embedded = embeddedFolioFunctions(`${folioScript()};({computeFolios,computeNumberingRuns,sequenceFolios})`)
    expect(embedded.computeFolios([{ numbering: { ...arabic, system: 'roman-upper', start: 4 } }])).toEqual([
      { number: 4, text: 'IV', printed: true },
    ])
    expect(embedded.sequenceFolios(2, 'roman-lower')).toEqual([
      { number: 1, text: 'i', printed: true },
      { number: 2, text: 'ii', printed: true },
    ])
    const runs = recordResult(embedded.computeNumberingRuns([{ numbering: arabic }]))
    expect(runs['totals']).toEqual(['1'])
  })

  test('embedded numbering source runs on its own', () => {
    const embedded = evaluateScript(`${numberingScript()};formatNumber(1994,"roman-upper")`)
    expect(embedded).toBe('MCMXCIV')
  })

  test('keeps embedded formatter and folio names after minification', async () => {
    const built = await Bun.build({
      entrypoints: ['virtual:folio-script'],
      minify: true,
      target: 'browser',
      conditions: ['@segnavia/source'],
      format: 'cjs',
      plugins: [
        {
          name: 'folio-script',
          setup(builder) {
            builder.onResolve({ filter: /^virtual:folio-script$/ }, () => ({ path: 'folio-script', namespace: 'virtual' }))
            builder.onLoad({ filter: /.*/, namespace: 'virtual' }, () => ({
              contents: [
                `import { folioScript } from ${JSON.stringify(`${import.meta.dir}/folio.ts`)}; `,
                'export const script = folioScript();',
              ].join(''),
              loader: 'ts',
            }))
          },
        },
      ],
    })
    expect(built.success).toBe(true)
    const bundle = await built.outputs[0]?.text()
    expect(bundle).toBeDefined()
    const script = stringResult(new Function('module', 'exports', `${String(bundle)};return module.exports.script`)({ exports: {} }, {}))
    const embedded = embeddedFolioFunctions(`${script};({computeFolios,computeNumberingRuns,sequenceFolios})`)
    expect(embedded.computeFolios([{ numbering: { ...arabic, system: 'hebrew', start: 15 } }])).toEqual([
      { number: 15, text: 'טו', printed: true },
    ])
    expect(embedded.sequenceFolios(2, 'roman-lower')).toEqual([
      { number: 1, text: 'i', printed: true },
      { number: 2, text: 'ii', printed: true },
    ])
  })
})
