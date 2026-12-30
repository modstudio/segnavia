import {
  Document,
  type DocumentInput,
  defaultNewId,
  type LogicalMargin,
  MM_PER_PT,
  type ParentPage,
  persistedFontManifestWithReferences,
  type Document as SegnaviaDocument,
  type TextDirection,
} from '@segnavia/format'
import { findActiveContent, type SanitizeOptions } from '@segnavia/html'
import { anchoredFrameStyle } from './anchored-frames.ts'
import { artPages } from './art-pages.ts'
import { bookChildren } from './book-children.ts'
import { chapterOpenings } from './chapter-openings.ts'
import { openingPage, type PageUse, storyPageUses } from './chapter-parents.ts'
import { bodyStories } from './chapter-stories.ts'
import { type ConditionMapper, conditionedHtml, documentConditions } from './conditions.ts'
import { type IdmlConversion, openerRequest } from './conversion.ts'
import { DirectionMarks } from './directions.ts'
import { FontMapper } from './fonts.ts'
import { importedChapters } from './imported-chapters.ts'
import { logicalMargin } from './margins.ts'
import { type MasterMapping, mapMasters } from './masters.ts'
import type { IdmlModel, IdmlStory } from './model.ts'
import { bothForms, titleMarks } from './opener-title.ts'
import { type MappedStory, mapOpeners, planOpeners } from './openers.ts'
import { assetResolver } from './placed-art.ts'
import { reportPlacements } from './placement-report.ts'
import { refusal } from './refusal.ts'
import { ReportCollector } from './report.ts'
import { type StoryHtmlResult, storyHtml } from './stories.ts'
import { LIST_CSS } from './story-workarounds.ts'
import { StyleMapper } from './styles.ts'
import { resolveSwatchColor } from './swatch-color.ts'
import { TableStyleMapper } from './table-styles.ts'
import { textPathDrawings } from './text-path.ts'
import type { IdmlAnchoredFrame, IdmlAssetMap, IdmlImportOptions } from './types.ts'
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

// Whether chapters open on rectos, reporting each that the file opens on a verso.
function rectoOpeningsFor(
  model: IdmlModel,
  emitted: { story: IdmlStory }[],
  storyPages: Map<string, PageUse[]>,
  report: ReportCollector,
): boolean {
  const openings = emitted.flatMap(({ story }) => {
    const opening = openingPage(story.id, model, storyPages)
    return opening ? [{ story: story.id, page: opening.page.id, role: opening.role }] : []
  })
  const policy = chapterOpenings(openings, model.preferences.facingPages)
  for (const opening of policy.verso) report.versoOpening(opening.story, opening.page)
  return policy.rectoOpenings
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

export function refuseActiveDocumentHtml(chapters: { html: string }[], parents: ParentPage[], options: SanitizeOptions = {}): void {
  const html = [
    ...chapters.map((chapter) => chapter.html),
    ...parents.flatMap((parent) => Object.values(parent.regions).map((region) => region.html)),
  ].join('')
  const active = findActiveContent(html, options)
  if (active.length > 0) throw refusal(`the imported document contains active content (${active.join(', ')})`, 'remove that active content')
}

type StyleSheetParts = ReturnType<StyleMapper['sheet']>

function bookPage(
  preferences: IdmlModel['preferences'],
  margin: LogicalMargin | undefined,
  columnGap: number | undefined,
): DocumentInput['page'] {
  return {
    paper: { width: preferences.pageWidth, height: preferences.pageHeight, unit: 'pt' },
    margin: margin ?? logicalMargin(preferences.margin, preferences.binding === 'right-to-left' ? 'left' : 'right'),
    ...(columnGap === undefined ? {} : { columnGap: columnGap * MM_PER_PT }),
  }
}

interface PlacedPagesInput {
  model: IdmlModel
  mapped: MappedStory[]
  storyPages: Map<string, PageUse[]>
  masters: MasterMapping
  report: ReportCollector
  conditions: ConditionMapper
  newId: () => string
  conversion: IdmlConversion | undefined
  asset: IdmlAssetMap | undefined
  assetPolicy: SanitizeOptions
  styles: StyleMapper
  bookDirection: TextDirection
}

// Title blocks on the opening pages and designed pages where no story reaches; art on any other page is reported.
function placedPages({
  model,
  mapped,
  storyPages,
  masters,
  report,
  conditions,
  newId,
  conversion,
  asset,
  assetPolicy,
  ...text
}: PlacedPagesInput) {
  const resolve = assetResolver(asset, report, assetPolicy)
  const planned =
    conversion?.openerPlan ??
    planOpeners(
      model,
      mapped.map(({ story }) => story),
      storyPages,
    )
  // A header never flows; a story only a path holds has no page, so it changes no flow.
  const flows = mapped.map(({ story }) => story.id).filter((id) => !planned.claimed.has(id))
  const paths = textPathDrawings({ model, mapped, storyPages, planned, flows, conditions, report, ...text })
  const openers = mapOpeners(model, mapped, storyPages, masters, report, {
    resolve,
    conditions,
    planned,
    requested: openerRequest(conversion),
    paths: paths.drawings,
  })
  const emitted = mapped.filter(({ story }) => !openers.claimed.has(story.id) && !paths.stories.has(story.id))
  const own = artPages({ model, flows, storyPages, masters, report, conditions, resolve, newId, paths: paths.drawings })
  reportPlacements(model, new Set([...openers.consumedPages, ...own.consumed]), report)
  return { openers, emitted, ownPages: own.pages }
}

// What reads the file's styles, and the marks for those the host named as directions.
function styleMappers(model: IdmlModel, report: ReportCollector, { font }: IdmlImportOptions, conversion: IdmlConversion | undefined) {
  const bookDirection: TextDirection = model.preferences.binding === 'right-to-left' ? 'rtl' : 'ltr'
  const fonts = new FontMapper(model.fonts ?? [], font, report)
  const styles = new StyleMapper(model.styles ?? [], model.swatches ?? [], report, bookDirection, fonts)
  const tableStyles = new TableStyleMapper(model.styles ?? [], model.swatches ?? [], report, (css) => styles.cssOverrideClass(css))
  const named = conversion?.answers.directions?.styles
  const directions = named && new DirectionMarks(model.styles ?? [], named, styles)
  return { bookDirection, fonts, styles, tableStyles, directions }
}

export function modelToDocument(
  model: IdmlModel,
  report = new ReportCollector(model.report),
  options: IdmlImportOptions = {},
  conversion?: IdmlConversion,
): SegnaviaDocument {
  const newId = options.newId ?? defaultNewId
  const { bookDirection, fonts, styles, tableStyles, directions } = styleMappers(model, report, options, conversion)
  const matchedVariables = matchVariables(model.textVariables ?? [], report)
  const bookLanguage = styles.rootLanguage()
  const storyPages = storyPageUses(model)
  const conditions = documentConditions(model, report)
  const stories = bodyStories(model, storyPages)
  const storyById = new Map(model.stories.map((story) => [story.id, story]))
  const frameByLocation = new Map((model.anchoredFrames ?? []).map((frame) => [frame.location, frame]))
  const usedVariables = new Map<string, StoryHtmlResult['variables'][number]>()
  const usedHeadTemplates = new Map<string, StoryHtmlResult['headTemplates'][number]>()
  const marks = titleMarks(model, conversion?.openerPlan, openerRequest(conversion))
  const renderStory = (story: IdmlStory, depth = 0, ancestors = new Set([story.id]), master = false): StoryHtmlResult => {
    const result = storyHtml({ ...story, textVariables: matchedVariables, master }, styles, report, bookDirection, bookLanguage, {
      tableStyles,
      conditions,
      directions,
      inlineParagraphs: depth > 0,
      title: marks(story.id),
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
        return conditionedHtml(`<span class="idml-anchored" style="${style}">${html}</span>`, conditions.layer(frame.layer), 'span')
      },
    })
    for (const variable of result.variables) usedVariables.set(variable.name, variable)
    for (const template of result.headTemplates) usedHeadTemplates.set(template.name, template)
    return result
  }
  const renderMaster = (story: IdmlStory) => renderStory(story, 0, new Set([story.id]), true)
  const masters = mapMasters(model, matchedVariables, styles, report, { renderStory: renderMaster, conditions })
  const mapped = stories.map((story) => ({ story, ...bothForms(renderStory(story)) }))
  const placed = { model, mapped, storyPages, masters, report, conditions, newId, styles, bookDirection }
  // Read once: asset markup and the finished document are judged against the same origins.
  const assetPolicy: SanitizeOptions = options.origins ? { origins: [...options.origins] } : {}
  const { openers, emitted, ownPages } = placedPages({ ...placed, conversion, asset: options.asset, assetPolicy })
  const rectoOpenings = rectoOpeningsFor(model, emitted, storyPages, report)
  const titleStyle = conversion?.answers.chapterTitles?.paragraphStyle
  const chapters = importedChapters(emitted, { model, storyPages, masters, report, newId, conditions, openers, titleStyle })
  masters.visibility.reportUnjudged(model.spreads.flatMap((spread) => spread.pages))
  if (chapters.length === 0 && ownPages.length === 0) throw refusal('the IDML has no stories', 'add at least one Story')
  refuseActiveDocumentHtml([...chapters, ...ownPages], masters.parents, assetPolicy)
  const book = bookChildren({ model, chapters, artPages: ownPages, storyPages, language: bookLanguage, report, newId, conversion })
  return Document.parse(
    {
      type: 'document',
      kind: 'book',
      title: model.id,
      mode: 'paginated',
      page: bookPage(model.preferences, masters.bookMargin, bodyColumnGap(model, stories, report)),
      settings: { dir: bookDirection, ...(bookLanguage ? { lang: bookLanguage } : {}) },
      style: importedStyle(tableStyles.css(), styles.sheet(), extraCss(masters.css, mapped), fonts),
      ...conditions.definitions(),
      ...directions?.fields(),
      rectoOpenings,
      parentPages: masters.parents.map(({ margin, ...parent }) => ({ type: 'parentPage', ...parent, geometry: { margin } })),
      variables: [...usedVariables.values()].map((variable) => ({ type: 'variable' as const, ...variable })),
      headTemplates: [...usedHeadTemplates.values()].map((template) => ({ type: 'headTemplate' as const, ...template })),
      ...book,
    },
    { newId },
  )
}
