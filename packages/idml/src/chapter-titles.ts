// A chapter's title is what the file sets in the style the host names; without one it has none.
import type { IdmlModel } from './model.ts'
import { ReportCollector } from './report.ts'
import { storyBlocks } from './story-blocks.ts'
import { rangeAttributes } from './story-tokens.ts'
import type { IdmlStory, IdmlTextNode } from './types.ts'

const NO_STYLE = '$ID/[No paragraph style]'

function paragraphs(root: IdmlTextNode | undefined): { style: string; text: string }[] {
  if (!root) return []
  // The story's own rendering reports what it leaves out, so this second reading reports nothing.
  return storyBlocks(root, new ReportCollector()).flatMap((block) => {
    if (block.kind !== 'paragraph') return []
    const text = block.tokens.map((token) => (token.kind === 'text' ? (token.text ?? '') : '')).join('')
    return [{ style: rangeAttributes(block.range)['AppliedParagraphStyle'] ?? NO_STYLE, text: text.replace(/\s+/g, ' ').trim() }]
  })
}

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
  const names = new Map((model.styles ?? []).filter((style) => style.kind === 'paragraph').map((style) => [style.id, style.name]))
  const byId = new Map(model.stories.map((story) => [story.id, story]))
  return (story) =>
    [...(headers.get(story.id) ?? []).map((id) => byId.get(id)), story]
      .flatMap((held) => paragraphs(held?.root))
      .find((paragraph) => paragraph.text && (names.get(paragraph.style) ?? paragraph.style) === paragraphStyle)?.text ?? ''
}
