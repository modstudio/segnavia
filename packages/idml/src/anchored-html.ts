// Sets the story of an inline anchored frame inside the text that holds it, or
// reports why it cannot be set there.
import type { TextDirection } from '@segnavia/format'
import { anchoredFrameStyle } from './anchored-frames.ts'
import { type ConditionMapper, conditionedHtml } from './conditions.ts'
import type { ReportCollector } from './report.ts'
import { resolveSwatchColor } from './swatch-color.ts'
import type { IdmlAnchoredFrame, IdmlStory, IdmlSwatch } from './types.ts'

interface AnchoredContext {
  /** The anchored frames by where the file writes them. */
  frames: Map<string, IdmlAnchoredFrame>
  stories: Map<string, IdmlStory>
  storyPages: { has(story: string): boolean }
  swatches: IdmlSwatch[]
  conditions: ConditionMapper
  report: ReportCollector
  depth: number
  ancestors: Set<string>
  render(story: IdmlStory, depth: number, ancestors: Set<string>): string
}

function anchoredFrameIssue(frame: IdmlAnchoredFrame, { storyPages, depth, ancestors }: AnchoredContext): string | undefined {
  if (frame.position !== 'InlinePosition') return frame.position
  if (ancestors.has(frame.story)) return 'cycle'
  if (storyPages.has(frame.story)) return 'InlinePosition'
  if (depth >= 3) return 'depth'
  if (frame.width === undefined) return 'missing geometry'
  return undefined
}

export function anchoredHtml(location: string, direction: TextDirection, context: AnchoredContext): string | undefined {
  const { report, depth, ancestors } = context
  const frame = context.frames.get(location)
  // A switched-off frame shows nothing, and is listed with the other switched-off items.
  if (frame?.hidden) return undefined
  if (!frame) {
    report.add(report.unsupportedElements, 'TextFrame', location)
    return undefined
  }
  if (frame.position === 'InlinePosition' && frame.anchorYoffset !== undefined && frame.anchorYoffset !== 0) {
    report.add(report.unsupportedElements, 'TextFrame anchored:AnchorYoffset', frame.location)
  }
  const issue = anchoredFrameIssue(frame, context)
  if (issue) {
    report.add(report.unsupportedElements, `TextFrame anchored:${issue}`, frame.location)
    return undefined
  }
  const nested = context.stories.get(frame.story)
  if (!nested) {
    report.add(report.unsupportedElements, 'TextFrame anchored:missing story', frame.location)
    return undefined
  }
  const html = context.render(nested, depth + 1, new Set([...ancestors, frame.story]))
  const style = anchoredFrameStyle(frame, (color) => resolveSwatchColor(color, context.swatches, report, frame.location, 'fill'), direction)
  return conditionedHtml(`<span class="idml-anchored" style="${style}">${html}</span>`, context.conditions.layer(frame.layer), 'span')
}
