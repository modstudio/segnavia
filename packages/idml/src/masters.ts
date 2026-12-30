import { BOOK_PARENT_NAMES, type LogicalMargin, type ParentPage, type PhysicalMargin } from '@segnavia/format'
import { roleFor } from './chapter-parents.ts'
import { logicalMargin } from './margins.ts'
import {
  IDML_NONE_MASTER,
  MasterChains,
  type MasterNode,
  masterPage,
  masterRoles,
  type PageRole,
  pageSideForRole,
  parentName,
} from './master-chain.ts'
import { type ParentBuildContext, parentRegions } from './master-regions.ts'
import type { IdmlModel } from './model.ts'
import { PageVisibility } from './page-visibility.ts'
import type { ReportCollector } from './report.ts'
import type { StoryHtmlResult } from './stories.ts'
import type { StyleMapper } from './styles.ts'
import type { IdmlMasterPage, IdmlMasterSpread, IdmlPage, IdmlStory, IdmlTextVariable } from './types.ts'

export { IDML_NONE_MASTER } from './master-chain.ts'

export interface MasterMapping {
  parents: ParentPage[]
  css: string
  bookMargin?: LogicalMargin | undefined
  parentFor(master: string | undefined, role: PageRole, location: string, hidden?: boolean): string
  visibility: PageVisibility
  mappedStories: Set<string>
  marginFor(page: IdmlPage, ordinal?: number): PhysicalMargin
}

function pageSide(page: IdmlMasterPage, role: PageRole, rtl: boolean): 'left' | 'right' {
  if (page.side === 'left' || page.side === 'right') return page.side
  return pageSideForRole(role, rtl)
}

function buildParent(node: MasterNode, chains: MasterChains, context: ParentBuildContext): ParentPage {
  const base = chains.baseOf(node)
  return {
    name: node.name,
    ...(base ? { basedOn: base.name } : {}),
    margin: logicalMargin(node.page.margin, pageSide(node.page, node.role, context.rtl)),
    regions: parentRegions(node, chains, context),
  }
}

function reportExtraPages(master: IdmlMasterSpread, selected: Set<string>, report: ReportCollector): void {
  for (const page of master.pages) {
    if (selected.has(page.id)) continue
    report.add(report.unsupportedElements, 'master page', `${master.name}#${page.id}`)
    for (const frame of page.frames) report.add(report.unsupportedElements, 'master TextFrame', `${master.name}#${frame.id}`)
  }
}

function buildParents(masters: IdmlMasterSpread[], chains: MasterChains, context: ParentBuildContext): ParentPage[] {
  const result: ParentPage[] = []
  for (const master of masters) {
    const selected = new Set<string>()
    for (const role of masterRoles(master)) {
      const page = masterPage(master, role, context.rtl)
      if (page) selected.add(page.id)
      const node = chains.node(master, role)
      if (node) result.push(buildParent(node, chains, context))
    }
    reportExtraPages(master, selected, context.report)
    for (const item of master.unmappedItems)
      context.report.add(context.report.unsupportedElements, `master ${item.type}`, `${master.name}#${item.id}`)
  }
  return result
}

function appliedBookMargin(model: IdmlModel, applied: Set<string>, report: ReportCollector): LogicalMargin | undefined {
  const masters = model.masterSpreads.filter((master) => applied.has(master.id))
  if (masters.length !== applied.size) return undefined
  const pages = masters.flatMap((master) => master.pages.map((page) => ({ master, page })))
  const first = pages[0]?.page.margin
  if (!first) return undefined
  const signature = (margin: typeof first) => `${margin.top},${margin.bottom},${margin.left},${margin.right}`
  if (pages.some(({ page }) => signature(page.margin) !== signature(first))) {
    for (const master of masters) {
      const margins = [...new Set(master.pages.map((page) => signature(page.margin)))]
      report.add(report.unsupportedElements, 'master margins disagree', `${master.name}:${margins.join('|')}`)
    }
    return undefined
  }
  return logicalMargin(first, model.preferences.binding === 'right-to-left' ? 'left' : 'right')
}

function parentLookup(
  byId: Map<string, IdmlMasterSpread>,
  applied: ReadonlySet<string>,
  visibility: PageVisibility,
  report: ReportCollector,
): MasterMapping['parentFor'] {
  return (masterId, role, location, hidden = false) => {
    if (!masterId || masterId === IDML_NONE_MASTER) return 'idml-none'
    const master = byId.get(masterId)
    if (master && applied.has(masterId)) {
      const name = parentName(master, role)
      return hidden ? visibility.bareParent(name) : name
    }
    report.addOnce(report.unsupportedElements, `applied master unknown:${masterId}`, location)
    return role === 'recto' ? BOOK_PARENT_NAMES.recto : BOOK_PARENT_NAMES.verso
  }
}

function marginLookup(model: IdmlModel, byId: Map<string, IdmlMasterSpread>): MasterMapping['marginFor'] {
  const rtl = model.preferences.binding === 'right-to-left'
  return (page, ordinal) => {
    const master = page.appliedMaster ? byId.get(page.appliedMaster) : undefined
    const resolved = master ? masterPage(master, roleFor(page, rtl, ordinal), rtl) : undefined
    return resolved?.margin ?? model.preferences.margin
  }
}

export function mapMasters(
  model: IdmlModel,
  variables: IdmlTextVariable[],
  styles: StyleMapper,
  report: ReportCollector,
  renderStory?: (story: IdmlStory) => StoryHtmlResult,
): MasterMapping {
  const rtl = model.preferences.binding === 'right-to-left'
  const applied = new Set(
    model.spreads.flatMap((spread) =>
      spread.pages.map((page) => page.appliedMaster).filter((id): id is string => Boolean(id && id !== IDML_NONE_MASTER)),
    ),
  )
  const chains = new MasterChains(model.masterSpreads, rtl, report)
  const reached = chains.reach(applied)
  const masters = model.masterSpreads.filter((master) => reached.has(master.id))
  const byId = new Map(model.masterSpreads.map((master) => [master.id, master]))
  for (const spread of model.spreads) {
    for (const page of spread.pages) {
      const id = page.appliedMaster
      if (id && id !== IDML_NONE_MASTER && !byId.has(id)) {
        report.addOnce(report.unsupportedElements, `applied master unknown:${id}`, page.id)
      }
    }
  }
  const css = [':where(.idml-master-region){position:relative;block-size:100%}']
  const mappedStories = new Set<string>()
  const context: ParentBuildContext = {
    model,
    variables,
    styles,
    report,
    rtl,
    stories: new Map(model.stories.map((story) => [story.id, story])),
    mappedStories,
    css,
    renderStory,
  }
  const parents = buildParents(masters, chains, context)
  const visibility = new PageVisibility(parents, report)
  if (model.spreads.some((spread) => spread.pages.some((page) => !page.appliedMaster || page.appliedMaster === IDML_NONE_MASTER))) {
    parents.push({ name: 'idml-none', basedOn: BOOK_PARENT_NAMES.blank, regions: {} })
  }
  for (const story of model.masterStoryIds) if (!mappedStories.has(story)) report.add(report.unsupportedElements, 'master story', story)
  const parentFor = parentLookup(byId, applied, visibility, report)
  const marginFor = marginLookup(model, byId)
  const bookMargin = appliedBookMargin(model, applied, report)
  return { parents, css: css.join(''), bookMargin, parentFor, visibility, mappedStories, marginFor }
}
