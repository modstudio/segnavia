// Turns each body story into the chapter it becomes.
import { CONDITION_ATTRIBUTE } from '@segnavia/format'
import { parseDocument } from '@segnavia/html'
import type { ImportedChapter } from './chapter-entries.ts'
import { chapterParents, documentPages, type PageUse } from './chapter-parents.ts'
import { chapterTitle } from './chapter-titles.ts'
import { type ConditionMapper, conditionedHtml } from './conditions.ts'
import type { MasterMapping } from './masters.ts'
import type { IdmlModel, IdmlStory } from './model.ts'
import { unmarked } from './opener-title.ts'
import type { OpenerMapping } from './openers.ts'
import type { ReportCollector } from './report.ts'
import type { StoryHtmlResult } from './stories.ts'

// Variables and conditions are declared on the whole document, so a chapter's own parse must not read them.
const DECLARED = ['data-variable', CONDITION_ATTRIBUTE].map((name) => name.slice('data-'.length)).join('|')
const DECLARED_ELSEWHERE = new RegExp(`\\bdata-(${DECLARED})=`, 'g')
const DEFERRED = new RegExp(`\\bdata-idml-(${DECLARED})=`, 'g')

interface ChapterContext {
  model: IdmlModel
  storyPages: Map<string, PageUse[]>
  masters: MasterMapping
  report: ReportCollector
  newId: () => string
  conditions: ConditionMapper
  openers: OpenerMapping
  titleStyle: string | undefined
}

/** The markup with an id on every block, as the document holds it. */
export function identified(html: string, newId: () => string): string {
  const deferred = html.replace(DECLARED_ELSEWHERE, 'data-idml-$1=')
  const document = parseDocument({ type: 'document', kind: 'page', children: [{ type: 'page', body: { html: deferred } }] }, { newId })
  const page = document.children[0]
  const parsed = page?.type === 'page' && page.body && 'html' in page.body ? page.body.html : deferred
  return parsed.replace(DEFERRED, 'data-$1=')
}

export function importedChapters(stories: { story: IdmlStory; mapped: StoryHtmlResult }[], context: ChapterContext): ImportedChapter[] {
  const { model, storyPages, masters, report, newId, conditions, openers, titleStyle } = context
  const { blocks } = openers
  const titleOf = chapterTitle(model, titleStyle, openers.headers)
  const frames = documentPages(model).flatMap((page) => page.bodyFrames ?? [])
  return stories.map(({ story, mapped }) => {
    const parentRules = chapterParents(story.id, model, storyPages, masters, report)
    const block = blocks.get(story.id) ?? ''
    const chapter = openers.opened.get(story.id)
    const led = Boolean(block) || chapter !== undefined
    const text = chapter?.text ?? unmarked(mapped.html)
    const held = frames.filter((frame) => frame.story === story.id)
    const hidden = conditions.story(story.id, held)
    // A title block or opener holds items of other layers, so beside one only the story's own text is conditional.
    const html = led ? `${block}${conditionedHtml(text, hidden)}` : text
    return {
      kind: 'chapter',
      story: story.id,
      title: titleOf(story),
      // A flow holds a block even where its title was all the story said.
      html: identified(html || '<p><br></p>', newId),
      ...(chapter ? { opener: chapter.opener } : {}),
      ...(parentRules ? { parentRules } : {}),
      ...(!led && hidden.length > 0 ? { conditions: hidden } : {}),
    }
  })
}
