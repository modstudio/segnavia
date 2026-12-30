import {
  Document,
  type DocumentInput,
  defaultNewId,
  MM_PER_PT,
  type ParentPage,
  type ParentRules,
  persistedFontManifestWithReferences,
  type Document as SegnaviaDocument,
} from '@segnavia/format'
import { findActiveContent, parseDocument } from '@segnavia/html'
import { anchoredFrameStyle } from './anchored-frames.ts'
import { chapterOpenings } from './chapter-openings.ts'
import { chapterParents, openingPage, storyPageUses } from './chapter-parents.ts'
import { orderedStories } from './chapter-stories.ts'
import type { IdmlConversion } from './conversion.ts'
import { FontMapper } from './fonts.ts'
import { logicalMargin } from './margins.ts'
import { mapMasters } from './masters.ts'
import type { IdmlModel, IdmlStory } from './model.ts'
import { mapOpeners } from './openers.ts'
import { reportPlacements } from './placement-report.ts'
import { refusal } from './refusal.ts'
import { ReportCollector } from './report.ts'
import { type StoryHtmlResult, storyHtml } from './stories.ts'
import { LIST_CSS } from './story-workarounds.ts'
import { StyleMapper } from './styles.ts'
import { resolveSwatchColor } from './swatch-color.ts'
import { TableStyleMapper } from './table-styles.ts'
import type { IdmlAnchoredFrame, IdmlImportOptions } from './types.ts'
import { matchVariables } from './variables.ts'

function bodyColumnGap(model: IdmlModel, stories: IdmlStory[], report: ReportCollector): number | undefined {
  const storyFrames = stories.flatMap((story) => (story.frame?.columns && story.frame.columns >= 2 ? [story.frame] : []))
  const frames = (model.bodyFramePreferences ?? storyFrames).filter((frame) => frame.columns >= 2)
  const representativeFrames = storyFrames.length > 0 ? storyFrames : frames
  const counts = new Map<number, number>()
  for (const frame of representativeFrames) counts.set(frame.gutter, (counts.get(frame.gutter) ?? 0) + 1)
  const selected = [...counts].sort((left, right) => right[1] - left[1])[0]?.[0]
  if (selected === undefined) return undefined
  for (const gutter of new Set(frames.map((frame) => frame.gutter).filter((gutter) => gutter !== selected))) {
    const frame = frames.find((candidate) => candidate.gutter === gutter)
    report.add(report.unsupportedElements, 'differing body frame gutters', frame?.location ?? model.id)
  }
  return selected
}

function anchoredFrameIssue(
  frame: IdmlAnchoredFrame,
  storyPages: { has(story: string): boolean },
  depth: number,
  ancestors: Set<string>,
): string | undefined {
  if (frame.position !== 'InlinePosition') return frame.position
  if (ancestors.has(frame.story)) return 'cycle'
  if (storyPages.has(frame.story)) return 'InlinePosition'
  if (depth >= 3) return 'depth'
  if (frame.width === undefined) return 'missing geometry'
  return undefined
}

// Fonts are read last because writing the style sheet resolves them.
function importedStyle(tableCss: string, sheet: StyleSheetParts, extraCss: string, mapper: FontMapper): DocumentInput['style'] {
  const css = `${tableCss}${sheet.css}${extraCss}`
  const { textStyles } = sheet
  const references = mapper.bookFonts()
  const named = Object.keys(textStyles).length > 0
  if (!css && !named && references.length === 0) return undefined
  const fonts = persistedFontManifestWithReferences(undefined, references)
  return { ...(named ? { textStyles } : {}), ...(css ? { css } : {}), ...(references.length > 0 ? { fonts } : {}) }
}

// Every body story reaches the document, as a chapter or inside a title block, so any of its lists does.
function extraCss(masterCss: string, mapped: { mapped: StoryHtmlResult }[]): string {
  return mapped.some((entry) => entry.mapped.list) ? `${masterCss}${LIST_CSS}` : masterCss
}

export function refuseActiveDocumentHtml(chapters: { html: string }[], parents: ParentPage[]): void {
  const html = [
    ...chapters.map((chapter) => chapter.html),
    ...parents.flatMap((parent) => Object.values(parent.regions).map((region) => region.html)),
  ].join('')
  const active = findActiveContent(html)
  if (active.length > 0) throw refusal(`the imported document contains active content (${active.join(', ')})`, 'remove that active content')
}

interface ImportedChapter {
  story: string
  title: string
  html: string
  parentRules?: ParentRules
}

type StyleSheetParts = ReturnType<StyleMapper['sheet']>
type DocumentChild = DocumentInput['children'][number]

function importedChapter(
  { story, mapped }: { story: IdmlStory; mapped: StoryHtmlResult },
  parentRules: ParentRules | undefined,
  openerHtml: ReadonlyMap<string, string>,
  newId: () => string,
): ImportedChapter {
  const deferred = (openerHtml.get(story.id) ?? mapped.html).replace(/\bdata-variable=/g, 'data-idml-variable=')
  const document = parseDocument({ type: 'document', kind: 'page', children: [{ type: 'page', body: { html: deferred } }] }, { newId })
  const page = document.children[0]
  const identified = page?.type === 'page' && page.body && 'html' in page.body ? page.body.html : deferred
  return {
    story: story.id,
    title: story.id,
    html: identified.replace(/\bdata-idml-variable=/g, 'data-variable='),
    ...(parentRules ? { parentRules } : {}),
  }
}

function chapterSection(chapter: ImportedChapter, newId: () => string): DocumentChild {
  return {
    type: 'section',
    id: newId(),
    title: chapter.title,
    ...(chapter.parentRules ? { parentRules: chapter.parentRules } : {}),
    children: [{ type: 'flow', html: chapter.html }],
  }
}

function partBody(chapters: ImportedChapter[], conversion: IdmlConversion, newId: () => string): DocumentChild[] {
  const marker = conversion.answers.parts
  if ('none' in marker) return chapters.map((chapter) => chapterSection(chapter, newId))
  const byStory = new Map(chapters.map((chapter) => [chapter.story, chapter]))
  const body: DocumentChild[] = conversion.parts.leadingStories
    .flatMap((story) => byStory.get(story) ?? [])
    .map((chapter) => chapterSection(chapter, newId))
  for (const [index, part] of conversion.parts.parts.entries()) {
    const runChapters = part.stories.flatMap((story) => byStory.get(story) ?? [])
    const openerStories = new Set(part.openerStories)
    const chapterStories = new Set(part.chapterStories)
    const opener = runChapters.filter((chapter) => openerStories.has(chapter.story))
    const children = runChapters.filter((chapter) => chapterStories.has(chapter.story)).map((chapter) => chapterSection(chapter, newId))
    body.push({
      type: 'part',
      id: newId(),
      name: `part-${index + 1}`,
      contents: true,
      ...(part.title ? { title: part.title } : {}),
      ...(opener.length > 0 ? { html: opener.map((chapter) => chapter.html).join('') } : {}),
      ...(opener[0]?.parentRules ? { parentRules: opener[0].parentRules } : {}),
      children,
    })
  }
  return body
}

export function modelToDocument(
  model: IdmlModel,
  report = new ReportCollector(model.report),
  options: IdmlImportOptions = {},
  conversion?: IdmlConversion,
): SegnaviaDocument {
  const newId = options.newId ?? defaultNewId
  const preferences = model.preferences
  const rightBinding = preferences.binding === 'right-to-left'
  const bookDirection = rightBinding ? 'rtl' : 'ltr'
  const fonts = new FontMapper(model.fonts ?? [], options.font, report)
  const styles = new StyleMapper(model.styles ?? [], model.swatches ?? [], report, bookDirection, fonts)
  const tableStyles = new TableStyleMapper(model.styles ?? [], model.swatches ?? [], report, (css) => styles.cssOverrideClass(css))
  const matchedVariables = matchVariables(model.textVariables ?? [], report)
  const bookLanguage = styles.rootLanguage()
  const storyPages = storyPageUses(model)
  const anchoredStoryIds = new Set((model.anchoredFrames ?? []).map((frame) => frame.story))
  const anchoredOnly = new Set([...anchoredStoryIds].filter((story) => !storyPages.has(story)))
  const stories = orderedStories(model, anchoredOnly)
  const storyById = new Map(model.stories.map((story) => [story.id, story]))
  const frameByLocation = new Map((model.anchoredFrames ?? []).map((frame) => [frame.location, frame]))
  const usedVariables = new Map<string, StoryHtmlResult['variables'][number]>()
  const usedHeadTemplates = new Map<string, StoryHtmlResult['headTemplates'][number]>()
  const renderStory = (story: IdmlStory, depth = 0, ancestors = new Set([story.id]), master = false): StoryHtmlResult => {
    const result = storyHtml({ ...story, textVariables: matchedVariables, master }, styles, report, bookDirection, bookLanguage, {
      tableStyles,
      inlineParagraphs: depth > 0,
      anchored: (location, direction): string | undefined => {
        const frame = frameByLocation.get(location)
        if (!frame) {
          report.add(report.unsupportedElements, 'TextFrame', location)
          return undefined
        }
        if (frame.position === 'InlinePosition' && frame.anchorYoffset !== undefined && frame.anchorYoffset !== 0) {
          report.add(report.unsupportedElements, 'TextFrame anchored:AnchorYoffset', frame.location)
        }
        const issue = anchoredFrameIssue(frame, storyPages, depth, ancestors)
        if (issue) {
          report.add(report.unsupportedElements, `TextFrame anchored:${issue}`, frame.location)
          return undefined
        }
        const nested = storyById.get(frame.story)
        if (!nested) {
          report.add(report.unsupportedElements, 'TextFrame anchored:missing story', frame.location)
          return undefined
        }
        const nestedAncestors = new Set(ancestors)
        nestedAncestors.add(frame.story)
        const html = renderStory(nested, depth + 1, nestedAncestors, master).html
        const style = anchoredFrameStyle(
          frame,
          (color) => resolveSwatchColor(color, model.swatches ?? [], report, frame.location, 'fill'),
          direction,
        )
        return `<span class="idml-anchored" style="${style}">${html}</span>`
      },
    })
    for (const variable of result.variables) usedVariables.set(variable.name, variable)
    for (const template of result.headTemplates) usedHeadTemplates.set(template.name, template)
    return result
  }
  const masters = mapMasters(model, matchedVariables, styles, report, (story) => renderStory(story, 0, new Set([story.id]), true))
  const mapped = stories.map((story) => ({ story, mapped: renderStory(story) }))
  const openers = mapOpeners(model, mapped, storyPages, masters, report, options.asset, conversion?.openerPlan)
  reportPlacements(model, openers.consumedPages, report)
  const emitted = mapped.filter(({ story }) => !openers.claimed.has(story.id))
  const openings = emitted.flatMap(({ story }) => {
    const opening = openingPage(story.id, model, storyPages)
    return opening ? [{ story: story.id, page: opening.page.id, role: opening.role }] : []
  })
  const openingPolicy = chapterOpenings(openings, preferences.facingPages)
  for (const opening of openingPolicy.verso) report.versoOpening(opening.story, opening.page)
  const chapters = emitted.map((entry) =>
    importedChapter(entry, chapterParents(entry.story.id, model, storyPages, masters, report), openers.html, newId),
  )
  masters.visibility.reportUnjudged(model.spreads.flatMap((spread) => spread.pages))
  if (chapters.length === 0) throw refusal('the IDML has no stories', 'add at least one Story')
  refuseActiveDocumentHtml(chapters, masters.parents)
  const columnGap = bodyColumnGap(model, stories, report)
  const body = conversion ? partBody(chapters, conversion, newId) : chapters.map((chapter) => chapterSection(chapter, newId))
  return Document.parse(
    {
      type: 'document',
      kind: 'book',
      title: model.id,
      mode: 'paginated',
      page: {
        paper: { width: preferences.pageWidth, height: preferences.pageHeight, unit: 'pt' },
        margin: masters.bookMargin ?? logicalMargin(preferences.margin, rightBinding ? 'left' : 'right'),
        ...(columnGap === undefined ? {} : { columnGap: columnGap * MM_PER_PT }),
      },
      settings: { dir: bookDirection, ...(bookLanguage ? { lang: bookLanguage } : {}) },
      style: importedStyle(tableStyles.css(), styles.sheet(), extraCss(masters.css, mapped), fonts),
      rectoOpenings: openingPolicy.rectoOpenings,
      parentPages: masters.parents.map(({ margin, ...parent }) => ({ type: 'parentPage', ...parent, geometry: { margin } })),
      variables: [...usedVariables.values()].map((variable) => ({ type: 'variable' as const, ...variable })),
      headTemplates: [...usedHeadTemplates.values()].map((template) => ({ type: 'headTemplate' as const, ...template })),
      children: [{ type: 'division', name: 'body', children: body }],
    },
    { newId },
  )
}
