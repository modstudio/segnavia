// A file numbers its pages section by section. A book has two numbering
// divisions, front matter and body, each in one system, and lets a section
// restart the count. This maps the one onto the other and names what it cannot.
import { type NumberSystem, numberSystemMaximum } from '@segnavia/format'
import type { IdmlSectionNumberingIssue, IdmlSectionNumberingReason } from './report.ts'
import type { IdmlSection } from './types.ts'

const SYSTEMS: Readonly<Record<string, NumberSystem>> = {
  Arabic: 'arabic',
  UpperRoman: 'roman-upper',
  LowerRoman: 'roman-lower',
  HebrewBiblical: 'hebrew',
  HebrewNonStandard: 'hebrew',
}

// Front matter is numbered in a system of lower rank than the body's: roman before
// arabic, and arabic before Hebrew.
const RANKS: Readonly<Record<NumberSystem, number>> = { 'roman-lower': 0, 'roman-upper': 0, arabic: 1, hebrew: 2 }

/** A story's flow and the indexes of the pages it is on. A part's opener cannot restart the count. */
export interface NumberedFlow {
  story: string
  pages: number[]
  partOpener: boolean
}

export interface SectionNumberingInput {
  sections: readonly IdmlSection[]
  pageIds: readonly string[]
  /** The book's top-level entries in reading order, each the flows it holds. */
  entries: readonly (readonly NumberedFlow[])[]
  /** The system a book takes when it states none. */
  defaultSystem: NumberSystem
}

export interface SectionNumberingPlan {
  /** How many leading entries are front matter. */
  frontEntries: number
  numbering?: { frontMatter?: NumberSystem; body?: NumberSystem }
  /** The restart number of each story that restarts the count. */
  restarts: Map<string, number>
  issues: IdmlSectionNumberingIssue[]
}

interface PlacedSection {
  section: IdmlSection
  page: number
}

interface Divisions {
  first: PlacedSection
  boundary: PlacedSection | undefined
  frontEntries: number
  front: NumberSystem | undefined
  body: NumberSystem | undefined
}

const restartsCount = (section: IdmlSection) => section.continueNumbering === false
const systemOf = (section: IdmlSection) => SYSTEMS[section.pageNumberStyle ?? 'Arabic']
const issue = (section: IdmlSection, reason: IdmlSectionNumberingReason): IdmlSectionNumberingIssue => ({
  section: section.id,
  page: section.pageStart,
  reason,
})

function bodyBoundary(sections: readonly PlacedSection[]): PlacedSection | undefined {
  const [first, ...rest] = sections
  const opening = first && systemOf(first.section)
  if (!opening) return undefined
  return rest.find(({ section }) => {
    const system = systemOf(section)
    return restartsCount(section) && system !== undefined && RANKS[system] > RANKS[opening]
  })
}

// The body starts at the boundary when any page from there on holds a flow. Front
// matter keeps its own system when entries lie on both sides, or when no flow is
// on its pages, as with a title page of artwork.
function divisions(first: PlacedSection, sections: readonly PlacedSection[], input: SectionNumberingInput): Divisions {
  const found = bodyBoundary(sections)
  const boundary = found && flowsBetween(input, found.page).length > 0 ? found : undefined
  const before = boundary ? input.entries.findIndex((entry) => !entry.some((flow) => flow.pages.some((page) => page < boundary.page))) : 0
  // No entry without an earlier page leaves nothing for the body, so none is front matter.
  const frontEntries = Math.max(before, 0)
  const front = boundary && (frontEntries > 0 || flowsBetween(input, 0, boundary.page).length === 0)
  return {
    first,
    boundary,
    frontEntries,
    front: front ? systemOf(first.section) : undefined,
    body: systemOf((boundary ?? first).section),
  }
}

/** The page the front matter ends before, for a section that is part of it. */
function frontEnd(placed: PlacedSection, found: Divisions): number | undefined {
  const end = found.front === undefined ? undefined : found.boundary?.page
  return end !== undefined && placed.page < end ? end : undefined
}

function flowsBetween(input: SectionNumberingInput, from: number, to = Number.POSITIVE_INFINITY): NumberedFlow[] {
  return input.entries.flat().filter((flow) => flow.pages.some((page) => page >= from && page < to))
}

function straddles(input: SectionNumberingInput, page: number): boolean {
  return input.entries.flat().some((flow) => flow.pages.some((at) => at < page) && flow.pages.some((at) => at >= page))
}

interface Restart {
  story?: string
  value?: number
  reason?: IdmlSectionNumberingReason
}

// A restart belongs to the flow that starts on the section's first page. A
// division already starts at 1 by itself, and pages without a flow need no number.
function restart(placed: PlacedSection, found: Divisions, system: NumberSystem, input: SectionNumberingInput): Restart {
  const value = placed.section.pageNumberStart ?? 1
  const maximum = numberSystemMaximum(system) ?? Number.MAX_SAFE_INTEGER
  if (!Number.isSafeInteger(value) || value < 1 || value > maximum) return { reason: 'restart' }
  const flows = flowsBetween(input, placed.page, frontEnd(placed, found))
  if (flows.length === 0) return {}
  const flow = flows.find((candidate) => Math.min(...candidate.pages) === placed.page)
  if (!flow) return { reason: straddles(input, placed.page) ? 'insideChapter' : 'noChapterStart' }
  const opensDivision = placed === found.first || (placed === found.boundary && found.front !== undefined)
  if (opensDivision && value === 1) return straddles(input, placed.page) ? { reason: 'insideChapter' } : {}
  return flow.partOpener ? { reason: 'partOpener' } : { story: flow.story, value }
}

function placedSections(input: SectionNumberingInput): { placed: PlacedSection[]; issues: IdmlSectionNumberingIssue[] } {
  const placed: PlacedSection[] = []
  const issues: IdmlSectionNumberingIssue[] = []
  for (const section of input.sections) {
    if (section.prefix) issues.push(issue(section, 'prefix'))
    const page = input.pageIds.indexOf(section.pageStart)
    if (page < 0) issues.push(issue(section, 'unknownPage'))
    else placed.push({ section, page })
  }
  return { placed: placed.sort((left, right) => left.page - right.page), issues }
}

function applySection(
  entry: PlacedSection,
  found: Divisions,
  input: SectionNumberingInput,
  plan: Pick<SectionNumberingPlan, 'restarts' | 'issues'>,
): void {
  const system = (frontEnd(entry, found) === undefined ? found.body : found.front) ?? input.defaultSystem
  if (systemOf(entry.section) !== system) plan.issues.push(issue(entry.section, 'style'))
  if (!restartsCount(entry.section)) return
  const { story, value, reason } = restart(entry, found, system, input)
  if (story !== undefined && value !== undefined) plan.restarts.set(story, value)
  if (reason) plan.issues.push(issue(entry.section, reason))
}

export function sectionNumbering(input: SectionNumberingInput): SectionNumberingPlan {
  const { placed, issues } = placedSections(input)
  const restarts = new Map<string, number>()
  const first = placed[0]
  if (!first) return { frontEntries: 0, restarts, issues }
  // One section that continues the count states nothing the book does not already do.
  if (placed.length === 1 && !restartsCount(first.section)) {
    if (systemOf(first.section) !== input.defaultSystem) issues.push(issue(first.section, 'style'))
    return { frontEntries: 0, restarts, issues }
  }
  const found = divisions(first, placed, input)
  for (const entry of placed) applySection(entry, found, input, { restarts, issues })
  const numbering = { ...(found.front ? { frontMatter: found.front } : {}), ...(found.body ? { body: found.body } : {}) }
  return { frontEntries: found.frontEntries, numbering, restarts, issues }
}
