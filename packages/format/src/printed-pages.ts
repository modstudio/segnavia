import { z } from 'zod'
import { BookOpens } from './book-opens.ts'
import { closedObject } from './closed-object.ts'
import { SectionNumbering } from './folio.ts'
import { HeadTemplates } from './head-template.ts'
import { LineNumbers, SideNotes } from './line-numbers.ts'
import { type LogicalMargin, RequiredLogicalMargin } from './margins.ts'
import { headTemplatePlacement } from './motif.ts'
import { NumberSystem } from './numbering.ts'
import { DefaultOutline } from './outline.ts'
import { RemovedParentPageFields } from './parent-page-fields.ts'
import { ParentRegions } from './parent-regions.ts'
import { BOOK_PARENT_NAMES, parentRuleIssues, parentRules, renamedParentRulesFieldIssue } from './parent-rules.ts'
import { RecordFacts, RecordValues } from './record-facts.ts'
import { CONTINUE_OPENS_REMEDY } from './section-opens-policy.ts'
import { StyleSets } from './style-sheet.ts'
import { Variables } from './variable.ts'

export const Fragmentation = z.enum(['safe', 'none'])
export type Fragmentation = z.infer<typeof Fragmentation>

export const ParentPage = closedObject({
  ...RemovedParentPageFields,
  name: z.string().min(1),
  basedOn: z.string().min(1).optional(),
  margin: RequiredLogicalMargin.optional(),
  regions: ParentRegions.default({}),
})

const PrintedSectionFields = {
  styleSet: z.string().optional(),
  id: z.string(),
  title: z.string().optional(),
  opens: BookOpens.optional(),
  numbering: SectionNumbering.optional(),
  parentRules: parentRules.optional(),
  parents: z.unknown().optional(),
  pageGeometry: z.string().optional(),
}

const PrintedFlowSection = closedObject({
  ...PrintedSectionFields,
  html: z.string(),
  values: RecordValues.optional(),
  record: RecordFacts.optional(),
  recordTemplate: closedObject({ name: z.string(), slots: z.array(closedObject({ key: z.string() })) }).optional(),
  recordBody: z.string().optional(),
})

const PrintedDesignedSection = closedObject({
  ...PrintedSectionFields,
  pages: z.array(closedObject({ html: z.string() })).min(1),
})

const PrintedSection = z.union([PrintedFlowSection, PrintedDesignedSection])

export const PrintedPages = closedObject({
  styleSets: StyleSets.optional(),
  outline: DefaultOutline,
  lineNumbers: LineNumbers.optional(),
  sideNotes: SideNotes.optional(),
  variables: Variables,
  headTemplates: HeadTemplates,
  parents: z.array(ParentPage).min(1),
  parentRules,
  rules: z.unknown().optional(),
  numbering: NumberSystem.optional(),
  fragmentation: Fragmentation.default('safe'),
  sections: z
    .array(PrintedSection)
    .min(1)
    .superRefine((sections, ctx) => {
      if (sections[0]?.opens !== 'continue') return
      ctx.addIssue({
        code: 'custom',
        path: [0, 'opens'],
        message: `The first printed section opens with continue but has no preceding flow; ${CONTINUE_OPENS_REMEDY}.`,
      })
    })
    .optional(),
})

export type ParentPage = z.infer<typeof ParentPage>
export type PrintedPages = z.infer<typeof PrintedPages>

export { BOOK_PARENT_NAMES } from './parent-rules.ts'

export function bookParentPages(margin: LogicalMargin): ParentPage[] {
  const held = () => ({ ...margin })
  const placement = (name: string, className: string) => {
    const attributes = Object.entries(headTemplatePlacement(name))
      .map(([key, value]) => `${key}="${value}"`)
      .join(' ')
    return `<div class="${className}" ${attributes}></div>`
  }
  const head = placement('segnavia:running-head', 'segnavia-running-head')
  const foot = placement('segnavia:folio', 'segnavia-folio')
  const headRegion = { edge: 'blockStart' as const, html: head }
  const footRegion = { edge: 'blockEnd' as const, html: foot }
  return [
    { name: BOOK_PARENT_NAMES.recto, margin: held(), regions: { head: headRegion, foot: footRegion } },
    { name: BOOK_PARENT_NAMES.verso, margin: held(), regions: { head: headRegion, foot: footRegion } },
    { name: BOOK_PARENT_NAMES.opener, margin: held(), regions: { foot: footRegion } },
    { name: BOOK_PARENT_NAMES.blank, margin: held(), regions: {} },
  ]
}

export function bookParents(margin: LogicalMargin, parents: readonly ParentPage[]): ParentPage[] {
  return [...bookParentPages(margin), ...parents]
}

export interface ResolvedParentPage {
  name: string
  margin: LogicalMargin
  regions: ParentPage['regions']
}

export interface TextArea {
  width: number
  height: number
}

export function textArea(parent: Pick<ResolvedParentPage, 'margin'>, paper: { width: number; height: number }): TextArea {
  return {
    width: paper.width - parent.margin.inlineStart - parent.margin.inlineEnd,
    height: paper.height - parent.margin.blockStart - parent.margin.blockEnd,
  }
}

const ZERO_PARENT_MARGIN: LogicalMargin = { blockStart: 0, blockEnd: 0, inlineStart: 0, inlineEnd: 0 }

export function resolveParentPages(parents: ParentPage[]): ResolvedParentPage[] {
  const source = new Map(parents.map((parent) => [parent.name, parent]))
  const resolved = new Map<string, ResolvedParentPage>()
  const resolve = (parent: ParentPage): ResolvedParentPage => {
    const held = resolved.get(parent.name)
    if (held) return held
    const baseParent = parent.basedOn ? source.get(parent.basedOn) : undefined
    const base = baseParent ? resolve(baseParent) : undefined
    const result = {
      name: parent.name,
      margin: parent.margin ?? base?.margin ?? ZERO_PARENT_MARGIN,
      regions: { ...(base?.regions ?? {}), ...parent.regions },
    }
    resolved.set(parent.name, result)
    return result
  }
  return parents.map(resolve)
}

export function parentListIssues(
  parents: ParentPage[],
  options: { path?: (string | number)[] | undefined; known?: Iterable<string> | undefined } = {},
): { path: (string | number)[]; message: string }[] {
  const issues: { path: (string | number)[]; message: string }[] = []
  const root = options.path ?? ['parents']
  const listed = new Map<string, ParentPage>()
  const known = new Set<string>([...(options.known ?? [])])
  parents.forEach((parent, index) => {
    if (parent.name.startsWith('segnavia:')) {
      issues.push({
        path: [...root, index, 'name'],
        message:
          `host parent page "${parent.name}" cannot use the built-in segnavia: namespace; give it a new name, ` +
          `set basedOn to "${parent.name}", and select the new name with parentRules to clear this refusal`,
      })
    }
    if (listed.has(parent.name))
      issues.push({
        path: [...root, index, 'name'],
        message: `parent page "${parent.name}" is duplicated; give every parent page a unique name to clear this refusal`,
      })
    listed.set(parent.name, parent)
    known.add(parent.name)
  })
  issues.push(...parentInheritanceIssues(parents, root, known, listed))
  return issues
}

function parentInheritanceIssues(
  parents: ParentPage[],
  root: (string | number)[],
  known: ReadonlySet<string>,
  listed: ReadonlyMap<string, ParentPage>,
): { path: (string | number)[]; message: string }[] {
  const issues: { path: (string | number)[]; message: string }[] = []
  parents.forEach((parent, index) => {
    if (parent.basedOn && !known.has(parent.basedOn)) {
      issues.push({
        path: [...root, index, 'basedOn'],
        message:
          `parent page "${parent.name}" is based on unknown parent page "${parent.basedOn}"; ` +
          'add that parent page or remove basedOn to clear this refusal',
      })
    }
    const chain: string[] = []
    let cursor: ParentPage | undefined = parent
    while (cursor) {
      if (chain.includes(cursor.name)) {
        const cycle = [...chain, cursor.name].join(' -> ')
        issues.push({
          path: [...root, index, 'basedOn'],
          message: `parent page inheritance has a cycle ${cycle}; remove a basedOn link to clear this refusal`,
        })
        break
      }
      chain.push(cursor.name)
      cursor = cursor.basedOn ? listed.get(cursor.basedOn) : undefined
    }
  })
  return issues
}

export function printedPagesIssues(value: PrintedPages): { path: (string | number)[]; message: string }[] {
  const issues = parentListIssues(value.parents)
  const names = new Set(value.parents.map((parent) => parent.name))
  issues.push(...parentRuleIssues(value.parentRules, names))
  if (value.rules !== undefined) {
    issues.push(renamedParentRulesFieldIssue('printed field rules', ['rules']))
  }
  value.sections?.forEach((section, index) => {
    if (section.parentRules) issues.push(...parentRuleIssues(section.parentRules, names, ['sections', index, 'parentRules']))
    if (section.parents !== undefined) {
      issues.push(renamedParentRulesFieldIssue('printed section field parents', ['sections', index, 'parents']))
    }
  })
  return issues
}

export function pagePrintedPagesIssues(page: {
  scripts: 'refuse' | 'sandboxed'
  print?: { margin?: unknown; bleed: number; marks: boolean } | undefined
  printedPages?: PrintedPages | undefined
}): { path: (string | number)[]; message: string }[] {
  if (!page.printedPages) return []
  const issues = printedPagesIssues(page.printedPages).map((issue) => ({ ...issue, path: ['printedPages', ...issue.path] }))
  if (!page.print)
    issues.push({ path: ['print'], message: 'printedPages could not establish a paper; add print.paper to clear this refusal' })
  if (page.scripts !== 'refuse') {
    issues.push({
      path: ['scripts'],
      message: 'printedPages could not establish deterministic cloned content; set scripts to "refuse" to clear this refusal',
    })
  }
  if (page.print?.margin)
    issues.push({
      path: ['print', 'margin'],
      message: 'printedPages and print.margin both own the margins; remove print.margin to clear this refusal',
    })
  return issues
}
