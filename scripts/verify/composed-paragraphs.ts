import { logicalExtent, verticalWritingMode } from '../../packages/frame/src/composer-axis-policy.ts'
import { contentInlineSize } from '../../packages/frame/src/composer-paragraph-box.ts'

export interface ComposedParagraphLines {
  paragraph: number
  lines: string[]
}

export interface ComposedLineWidthReport {
  paragraphs: number
  maxLines: number
  checked: number
  failures: { paragraph: number; line: number; width: number; measure: number }[]
  optOuts: { kind: string; lines: number; composedLines: number; copies: number }[]
}

export interface ComposedNoteParagraphReport {
  paragraphs: number
  matches: boolean
  detail: string
}

export interface ComposedHyphenationReport {
  cases: { kind: string; lines: number; oneWordNonFinalLines: string[] }[]
}

export function composedParagraphLines(): ComposedParagraphLines[] {
  return Array.from(document.querySelectorAll('p'))
    .map((paragraph, index) => ({
      paragraph: index,
      lines: Array.from(paragraph.querySelectorAll(':scope > span[data-segnavia-line]')).map((line) => line.textContent ?? ''),
    }))
    .filter((paragraph) => paragraph.lines.length > 0)
}

export function composedHyphenationReport(): ComposedHyphenationReport {
  return {
    cases: Array.from(document.querySelectorAll<HTMLElement>('[data-segnavia-galley-source] [data-hyphenation-check]')).map((paragraph) => {
      const lines = Array.from(paragraph.querySelectorAll<HTMLElement>(':scope > span[data-segnavia-line]'))
      return {
        kind: paragraph.getAttribute('data-hyphenation-check') ?? '',
        lines: lines.length,
        oneWordNonFinalLines: lines
          .slice(0, -1)
          .map((line) => line.textContent.trim())
          .filter((line) => line.split(/\s+/u).filter(Boolean).length <= 1),
      }
    }),
  }
}

function composedLineWidthReportImpl(): ComposedLineWidthReport {
  function browserLineCount(paragraph: HTMLElement): number {
    const range = document.createRange()
    range.selectNodeContents(paragraph)
    const vertical = verticalWritingMode(getComputedStyle(paragraph).writingMode)
    const starts = Array.from(range.getClientRects(), (rect) => (vertical ? rect.left : rect.top)).sort((a, b) => a - b)
    return starts.reduce(
      (count, start, index) => (index === 0 || Math.abs(start - (starts[index - 1] ?? start)) > 0.5 ? count + 1 : count),
      0,
    )
  }
  function paragraphReport(paragraph: HTMLElement, paragraphIndex: number) {
    const lines = Array.from(paragraph.querySelectorAll<HTMLElement>(':scope > span[data-segnavia-line]'))
    if (lines.length === 0) return undefined
    const style = getComputedStyle(paragraph)
    const box = paragraph.getBoundingClientRect()
    const measure = contentInlineSize(box, style)
    const measured = lines.flatMap((line, lineIndex) => {
      if (lineIndex === lines.length - 1 || line.style.textAlign === 'start') return []
      const range = document.createRange()
      range.selectNodeContents(line)
      const rect = range.getBoundingClientRect()
      return [{ paragraph: paragraphIndex, line: lineIndex, width: logicalExtent(rect, style.writingMode, 'inline'), measure }]
    })
    return { lines: lines.length, measured }
  }
  const reports = Array.from(document.querySelectorAll<HTMLElement>('p')).flatMap((paragraph, index) => {
    const report = paragraphReport(paragraph, index)
    return report ? [report] : []
  })
  const measured = reports.flatMap((report) => report.measured)
  return {
    paragraphs: reports.length,
    maxLines: Math.max(0, ...reports.map((report) => report.lines)),
    checked: measured.length,
    failures: measured.filter(({ width, measure }) => Math.abs(width - measure) > 0.5),
    optOuts: Array.from(document.querySelectorAll<HTMLElement>('[data-segnavia-galley-source] p[data-composition-opt-out]')).map(
      (paragraph) => {
        const kind = paragraph.getAttribute('data-composition-opt-out') ?? ''
        return {
          kind,
          lines: browserLineCount(paragraph),
          composedLines: paragraph.querySelectorAll(':scope > span[data-segnavia-line]').length,
          copies: document.querySelectorAll(`p[data-composition-opt-out="${CSS.escape(kind)}"]`).length,
        }
      },
    ),
  }
}

export const composedLineWidthReport = new Function(
  `return function composedLineWidthReport(){${verticalWritingMode.toString()}${logicalExtent.toString()}${contentInlineSize.toString()}return (${composedLineWidthReportImpl.toString()})();}`,
)() as typeof composedLineWidthReportImpl

export function composedNoteParagraphReport(): ComposedNoteParagraphReport {
  function visible(element: HTMLElement, clip: DOMRect): boolean {
    const box = element.getBoundingClientRect()
    return Math.min(box.bottom, clip.bottom) - Math.max(box.top, clip.top) > 0.5
  }
  function reportFor(source: HTMLElement) {
    const sourceLines = source.querySelectorAll(':scope > span[data-segnavia-line]').length
    if (sourceLines === 0) return undefined
    const flow = source.closest<HTMLElement>('[data-segnavia-flow]')
    const flowId = flow?.getAttribute('data-segnavia-flow') ?? ''
    const blockIndex = flow ? Array.from(flow.children).indexOf(source) : -1
    const windows = Array.from(document.querySelectorAll<HTMLElement>(`[data-segnavia-window][data-flow="${CSS.escape(flowId)}"]`))
    const clones = windows.flatMap((window) => {
      const clone = window.querySelector<HTMLElement>(`[data-segnavia-block="${blockIndex}"]`)
      return clone ? [{ window, clone }] : []
    })
    const windowLines = clones.reduce(
      (count, { window, clone }) =>
        count +
        Array.from(clone.querySelectorAll<HTMLElement>(':scope > span[data-segnavia-line]')).filter((line) =>
          visible(line, window.getBoundingClientRect()),
        ).length,
      0,
    )
    const refSelector = '.segnavia-note-ref > a[href^="#"]:not([data-segnavia-composition-continuation])'
    const sourceRefs = source.querySelectorAll(refSelector).length
    const windowRefs = clones.reduce(
      (count, { window, clone }) =>
        count +
        Array.from(clone.querySelectorAll<HTMLElement>(refSelector)).filter((ref) => visible(ref, window.getBoundingClientRect())).length,
      0,
    )
    return {
      matches: sourceLines === windowLines && sourceRefs === windowRefs,
      detail: `${flowId}:${blockIndex} lines=${sourceLines}/${windowLines} refs=${sourceRefs}/${windowRefs}`,
    }
  }
  const sources = Array.from(
    document.querySelectorAll<HTMLElement>('[data-segnavia-galley-source] p:has(.segnavia-note-ref > a[href^="#"])'),
  )
  const reports = sources.flatMap((source) => {
    const report = reportFor(source)
    return report ? [report] : []
  })
  return {
    paragraphs: reports.length,
    matches: reports.every((report) => report.matches),
    detail: reports.map((report) => report.detail).join('|'),
  }
}
