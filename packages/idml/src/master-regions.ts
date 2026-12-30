// Parent pages merge regions by name, so a region holds the whole chain's boxes
// on the applying master's margins, and is omitted only where the base's region
// already draws the same thing.
import type { ParentPage } from '@segnavia/format'
import serialize from 'dom-serializer'
import { Element } from 'domhandler'
import { parseDocument } from 'htmlparser2'
import { type ConditionMapper, conditionAttributes } from './conditions.ts'
import { type MasterChains, type MasterNode, masterPageSide } from './master-chain.ts'
import { MASTER_REGIONS, type MasterRegion, type MasterSheet } from './master-frames.ts'
import type { IdmlModel } from './model.ts'
import { positionedBoxStyle } from './positioned-box.ts'
import type { ReportCollector } from './report.ts'
import { type StoryHtmlResult, storyHtml } from './stories.ts'
import type { StyleMapper } from './styles.ts'
import type { IdmlMasterFrame, IdmlMasterSpread, IdmlStory, IdmlTextVariable } from './types.ts'

export interface ParentBuildContext {
  model: IdmlModel
  variables: IdmlTextVariable[]
  styles: StyleMapper
  report: ReportCollector
  rtl: boolean
  stories: Map<string, IdmlStory>
  mappedStories: Set<string>
  css: string[]
  conditions?: ConditionMapper | undefined
  renderStory?: ((story: IdmlStory) => StoryHtmlResult) | undefined
}

interface PlacedFrame {
  master: IdmlMasterSpread
  frame: IdmlMasterFrame
  declarations: string
}

type Composition = Map<MasterRegion['name'], PlacedFrame[]>

function sheetFor(node: MasterNode, context: ParentBuildContext): MasterSheet {
  const { page, role } = node
  const side = masterPageSide(page, role, context.rtl)
  const { pageWidth: width, pageHeight: height } = context.model.preferences
  return { width, height, margin: page.margin, side }
}

function place(frame: IdmlMasterFrame, region: MasterRegion, sheet: MasterSheet, rtl: boolean): string {
  const box = region.box(sheet)
  const { left, top, width, height } = frame.bounds
  return positionedBoxStyle(
    { left, top, right: left + width, bottom: top + height },
    {
      pageWidth: sheet.width,
      margin: { ...sheet.margin, left: box.left, right: sheet.width - box.right },
      rtl,
      blockOrigin: box.top,
      unit: 'mm',
    },
  )
}

// Base frames come first, so a master's own frames paint over what it inherits.
function compose(node: MasterNode, sheet: MasterSheet, chains: MasterChains, context: ParentBuildContext): Composition {
  const base = chains.baseOf(node)
  const result: Composition = base ? compose(base, sheet, chains, context) : new Map<MasterRegion['name'], PlacedFrame[]>()
  for (const frame of node.page.frames) {
    const region = MASTER_REGIONS.find((candidate) => candidate.holds(frame.bounds, sheet))
    if (!region) {
      context.report.addOnce(context.report.unsupportedElements, 'master TextFrame', `${node.master.name}#${frame.id}`)
      continue
    }
    const placed = { master: node.master, frame, declarations: place(frame, region, sheet, context.rtl) }
    result.set(region.name, [...(result.get(region.name) ?? []), placed])
  }
  return result
}

function reportFurniture(mapped: StoryHtmlResult, location: string, report: ReportCollector): void {
  if (mapped.folio) report.workaround('pageNumberFrame', 'folio', location)
  if (mapped.headTemplates.length > 0) report.workaround('runningHeadFrame', 'headTemplate', location)
}

function frameBox({ master, frame, declarations }: PlacedFrame, context: ParentBuildContext): Element | undefined {
  const story = context.stories.get(frame.story)
  if (!story) {
    context.report.add(context.report.unsupportedElements, 'master story missing', `${master.name}#${frame.id}`)
    return undefined
  }
  const className = `idml-master-frame-${context.css.length}`
  const mapped = context.renderStory
    ? context.renderStory(story)
    : storyHtml(
        { ...story, textVariables: context.variables, master: true },
        context.styles,
        context.report,
        context.rtl ? 'rtl' : 'ltr',
        undefined,
      )
  reportFurniture(mapped, `${master.name}#${frame.id}`, context.report)
  context.css.push(`:where(.${className}){${declarations}}`)
  context.mappedStories.add(frame.story)
  const held = conditionAttributes(context.conditions?.layer(frame.layer) ?? [])
  return new Element('div', { class: className, ...held }, parseDocument(mapped.html, { xmlMode: false }).children)
}

function regionHtml(frames: PlacedFrame[], context: ParentBuildContext): string {
  const boxes = frames.flatMap((placed) => frameBox(placed, context) ?? [])
  return serialize(new Element('div', { class: 'idml-master-region' }, boxes), { xmlMode: false, encodeEntities: 'utf8' })
}

const signature = (frames: PlacedFrame[]) => frames.map(({ frame, declarations }) => `${frame.id}:${declarations}`).join('|')

function sameMargins(left: MasterNode, right: MasterNode): boolean {
  return (['top', 'bottom', 'left', 'right'] as const).every((edge) => left.page.margin[edge] === right.page.margin[edge])
}

export function parentRegions(node: MasterNode, chains: MasterChains, context: ParentBuildContext): ParentPage['regions'] {
  const own = compose(node, sheetFor(node, context), chains, context)
  const base = chains.baseOf(node)
  const inherited: Composition = base
    ? compose(base, sheetFor(base, context), chains, context)
    : new Map<MasterRegion['name'], PlacedFrame[]>()
  const aligned = base !== undefined && sameMargins(node, base)
  const regions: ParentPage['regions'] = {}
  for (const region of MASTER_REGIONS) {
    const frames = own.get(region.name) ?? []
    const held = inherited.get(region.name) ?? []
    if (aligned && signature(frames) === signature(held)) continue
    // An empty region hides a base region that this master's margins do not hold.
    if (frames.length === 0 && held.length === 0) continue
    regions[region.name] = { edge: region.edge, html: regionHtml(frames, context) }
  }
  return regions
}
