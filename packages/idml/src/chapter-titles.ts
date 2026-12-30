// A chapter's title is what the file sets in the style the host names; without one it has none.
import type { IdmlModel } from './model.ts'
import { firstInStyle, paragraphStyleNamer, styledRanges } from './paragraph-text.ts'
import type { IdmlStory } from './types.ts'

/**
 * Titles a chapter from the first paragraph in the style, reading the headers its title block
 * claims before its own flow, as the page does.
 */
export function chapterTitle(
  model: IdmlModel,
  paragraphStyle: string | undefined,
  headers: ReadonlyMap<string, string[]>,
): (story: IdmlStory) => string {
  if (paragraphStyle === undefined) return () => ''
  const styleName = paragraphStyleNamer(model)
  const byId = new Map(model.stories.map((story) => [story.id, story]))
  const paragraphs = (story: IdmlStory | undefined) =>
    styledRanges(story?.root).flatMap((range) => range.paragraphs.map((text) => ({ style: styleName(range.style), text })))
  return (story) => {
    const held = [...(headers.get(story.id) ?? []).map((id) => byId.get(id)), story]
    return firstInStyle(held.flatMap(paragraphs), paragraphStyle) ?? ''
  }
}
