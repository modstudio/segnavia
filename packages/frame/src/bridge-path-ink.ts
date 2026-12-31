/**
 * Centres a marked line on a path by the letters printed, not by the font's box:
 * the line is measured on a canvas and its baseline moved so the ink has equal
 * room on both sides of the path. Each function is embedded in the frame by its
 * source text.
 */
import { embedFunction } from '@segnavia/html'
import { markedTextPath } from './bridge-path-fit.ts'

/** The nearest keyword for a computed `font-stretch`; a canvas font takes no percentage. */
export function stretchKeyword(stretch: string): string {
  const keywords: [number, string][] = [
    [50, 'ultra-condensed'],
    [62.5, 'extra-condensed'],
    [75, 'condensed'],
    [87.5, 'semi-condensed'],
    [100, 'normal'],
    [112.5, 'semi-expanded'],
    [125, 'expanded'],
    [150, 'extra-expanded'],
    [200, 'ultra-expanded'],
  ]
  const percent = stretch.endsWith('%') ? Number.parseFloat(stretch) : Number.NaN
  if (!Number.isFinite(percent)) return 'normal'
  return keywords.reduce((best, each) => (Math.abs(each[0] - percent) < Math.abs(best[0] - percent) ? each : best))[1]
}

/** The characters a line prints: its collapsed text after `text-transform`. */
export function printedText(text: string, transform: string, lang: string | undefined): string {
  const line = text.replace(/[\t\n\r ]+/g, ' ').trim()
  if (transform === 'uppercase') return line.toLocaleUpperCase(lang)
  if (transform === 'lowercase') return line.toLocaleLowerCase(lang)
  if (transform !== 'capitalize') return line
  return line.replace(/(^| )(\S)/g, (_, space: string, first: string) => space + first.toLocaleUpperCase(lang))
}

/**
 * The `baseline-shift`, in em, that puts the middle of ink reaching `ascent`
 * above and `descent` below the baseline on the path; none without measured ink.
 */
export function inkShift(ascent: number, descent: number): number | undefined {
  if (!Number.isFinite(ascent) || !Number.isFinite(descent) || ascent + descent <= 0) return undefined
  return (descent - ascent) / 2
}

/** Measures one line's ink in its computed font; none when the measurement cannot be established. */
export function lineInkShift(line: Element): number | undefined {
  const style = getComputedStyle(line)
  const context = line.ownerDocument.createElement('canvas').getContext('2d')
  if (!context) return undefined
  const size = 1000
  const slant = style.fontStyle.startsWith('oblique') ? 'oblique' : style.fontStyle
  const unset = context.font
  const stretch = stretchKeyword(style.getPropertyValue('font-stretch'))
  context.font = `${slant} ${style.fontWeight} ${stretch} ${String(size)}px ${style.fontFamily}`
  if (context.font === unset) return undefined
  context.direction = style.direction === 'rtl' ? 'rtl' : 'ltr'
  Reflect.set(context, 'fontVariantCaps', style.fontVariantCaps)
  const lang = line.closest('[lang]')?.getAttribute('lang') ?? ''
  const text = printedText(line.textContent, style.textTransform, lang === '' ? undefined : lang)
  if (!text) return undefined
  const ink = context.measureText(text)
  return inkShift(ink.actualBoundingBoxAscent / size, ink.actualBoundingBoxDescent / size)
}

/** Applies the alignment to each marked line; anything else keeps what its author wrote. */
export function alignInkCentered(marked: Iterable<Element>): void {
  for (const element of marked) {
    if (element.namespaceURI !== 'http://www.w3.org/2000/svg' || !element.closest('text')) continue
    const line = markedTextPath(element)
    if (!line) continue
    let shift: number | undefined
    try {
      shift = lineInkShift(line)
    } catch {
      continue
    }
    if (shift === undefined) continue
    line.style.dominantBaseline = 'alphabetic'
    line.style.baselineShift = `${String(shift)}em`
  }
}

/** Requires `markedTextPath`, which the path fit embeds. */
export function embeddedPathInkFunctions(): string {
  return `${embedFunction('stretchKeyword', stretchKeyword)}
${embedFunction('printedText', printedText)}
${embedFunction('inkShift', inkShift)}
${embedFunction('lineInkShift', lineInkShift)}
${embedFunction('alignInkCentered', alignInkCentered)}`
}
