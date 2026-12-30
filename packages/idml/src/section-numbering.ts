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

/** A flow, keyed by its story or by the page it is, and the pages it is on. A part's opener cannot restart the count. */
export interface SectionFlow {
  key: string
  pages: string[]
  partOpener: boolean
}

export interface SectionNumberingInput {
  sections: readonly IdmlSection[]
  /** The body pages in reading order. */
  pages: readonly { id: string; name: string }[]
  /** The book's top-level entries in reading order, each the flows it holds. */
  entries: readonly (readonly SectionFlow[])[]
  /** The system a book takes when it states none. */
  defaultSystem: NumberSystem
}

export interface SectionNumberingPlan {
  /** How many leading entries are front matter. The document builds one node per entry, in the same order. */
  frontEntries: number
  numbering?: { frontMatter?: NumberSystem; body?: NumberSystem }
  /** The restart number of each flow that restarts the count, by its key. */
  restarts: Map<string, number>
  issues: IdmlSectionNumberingIssue[]
}

// A flow with its pages as places in the reading order.
interface NumberedFlow {
  key: string
  pages: number[]
  partOpener: boolean
}

interface NumberedInput {
  entries: readonly (readonly NumberedFlow[])[]
  defaultSystem: NumberSystem
}

interface PlacedSection {
  section: IdmlSection
  page: number
  /** The start page as the file names it. */
  label: string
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
const issue = (section: IdmlSection, page: string, reason: IdmlSectionNumberingReason): IdmlSectionNumberingIssue => ({
  section: section.id,
  page,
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

// The body's numbering boundary, only where a flow is on it or after it.
function reachedBoundary(sections: readonly PlacedSection[], flowPages: readonly number[]): PlacedSection | undefined {
  const found = bodyBoundary(sections)
  return found && flowPages.some((page) => page >= found.page) ? found : undefined
}

const spans = (flows: readonly NumberedFlow[], page: number) =>
  flows.some((flow) => flow.pages.some((at) => at < page)) && flows.some((flow) => flow.pages.some((at) => at >= page))

// The body starts at the boundary when any page from there on holds a flow. Front
// matter is stated only where the boundary falls between entries, so none where an
// entry runs across it; a title page of artwork leaves it with no entry at all.
function divisions(first: PlacedSection, sections: readonly PlacedSection[], input: NumberedInput): Divisions {
  const boundary = reachedBoundary(
    sections,
    input.entries.flat().flatMap((flow) => flow.pages),
  )
  const split = boundary && !input.entries.some((entry) => spans(entry, boundary.page)) ? boundary : undefined
  const frontEntries = split ? input.entries.findIndex((entry) => !entry.some((flow) => flow.pages.some((page) => page < split.page))) : 0
  return {
    first,
    boundary,
    frontEntries,
    front: split ? systemOf(first.section) : undefined,
    body: systemOf((boundary ?? first).section),
  }
}

/** The page the front matter ends before, for a section that is part of it. */
function frontEnd(placed: PlacedSection, found: Divisions): number | undefined {
  const end = found.front === undefined ? undefined : found.boundary?.page
  return end !== undefined && placed.page < end ? end : undefined
}

function flowsBetween(input: NumberedInput, from: number, to = Number.POSITIVE_INFINITY): NumberedFlow[] {
  return input.entries.flat().filter((flow) => flow.pages.some((page) => page >= from && page < to))
}

function straddles(input: NumberedInput, page: number): boolean {
  return input.entries.flat().some((flow) => spans([flow], page))
}

interface Restart {
  key?: string
  value?: number
  reason?: IdmlSectionNumberingReason
}

// A restart belongs to the flow that starts on the section's first page. A
// division already starts at 1 by itself, and pages without a flow need no number.
function restart(placed: PlacedSection, found: Divisions, system: NumberSystem, input: NumberedInput): Restart {
  const value = placed.section.pageNumberStart ?? 1
  const maximum = numberSystemMaximum(system) ?? Number.MAX_SAFE_INTEGER
  if (!Number.isSafeInteger(value) || value < 1 || value > maximum) return { reason: 'restart' }
  const flows = flowsBetween(input, placed.page, frontEnd(placed, found))
  if (flows.length === 0) return {}
  const flow = flows.find((candidate) => Math.min(...candidate.pages) === placed.page)
  if (!flow) return { reason: straddles(input, placed.page) ? 'insideChapter' : 'noChapterStart' }
  const opensDivision = placed === found.first || (placed === found.boundary && found.front !== undefined)
  if (opensDivision && value === 1) return straddles(input, placed.page) ? { reason: 'insideChapter' } : {}
  return flow.partOpener ? { reason: 'partOpener' } : { key: flow.key, value }
}

function placedSections(
  input: Pick<SectionNumberingInput, 'sections' | 'pages'>,
  ordinals: ReadonlyMap<string, number>,
): { placed: PlacedSection[]; issues: IdmlSectionNumberingIssue[] } {
  const placed: PlacedSection[] = []
  const issues: IdmlSectionNumberingIssue[] = []
  for (const section of input.sections) {
    const page = ordinals.get(section.pageStart)
    const label = (page === undefined ? undefined : input.pages[page]?.name) ?? section.pageStart
    if (section.prefix) issues.push(issue(section, label, 'prefix'))
    if (page === undefined) issues.push(issue(section, label, 'unknownPage'))
    else placed.push({ section, page, label })
  }
  return { placed: placed.sort((left, right) => left.page - right.page), issues }
}

// Where the numbering marks no start, the body starts on the first page a story reaches.
function firstStoryPageFallback(pages: readonly { stories: readonly string[] }[]): number {
  return pages.findIndex((page) => page.stories.length > 0)
}

/** The place of the page the body starts on, given the pages that hold something. */
export function bodyStartPage({
  sections,
  pages,
  flowPages,
}: {
  sections: readonly IdmlSection[]
  pages: readonly { id: string; name: string; stories: readonly string[] }[]
  flowPages: readonly number[]
}): number {
  const ordinals = new Map(pages.map((page, index) => [page.id, index]))
  const { placed } = placedSections({ sections, pages }, ordinals)
  return reachedBoundary(placed, flowPages)?.page ?? firstStoryPageFallback(pages)
}

function numbered(input: SectionNumberingInput, ordinals: ReadonlyMap<string, number>): NumberedInput {
  const entries = input.entries.map((entry) =>
    entry.map((flow) => ({ ...flow, pages: flow.pages.flatMap((page) => ordinals.get(page) ?? []) })),
  )
  return { entries, defaultSystem: input.defaultSystem }
}

function applySection(
  entry: PlacedSection,
  found: Divisions,
  input: NumberedInput,
  plan: Pick<SectionNumberingPlan, 'restarts' | 'issues'>,
): void {
  const system = (frontEnd(entry, found) === undefined ? found.body : found.front) ?? input.defaultSystem
  if (systemOf(entry.section) !== system) plan.issues.push(issue(entry.section, entry.label, 'style'))
  if (!restartsCount(entry.section)) return
  const { key, value, reason } = restart(entry, found, system, input)
  if (key !== undefined && value !== undefined) plan.restarts.set(key, value)
  if (reason) plan.issues.push(issue(entry.section, entry.label, reason))
}

export function sectionNumbering(input: SectionNumberingInput): SectionNumberingPlan {
  const ordinals = new Map(input.pages.map((page, index) => [page.id, index]))
  const { placed, issues } = placedSections(input, ordinals)
  const restarts = new Map<string, number>()
  const first = placed[0]
  if (!first) return { frontEntries: 0, restarts, issues }
  // One section that continues the count states nothing the book does not already do.
  if (placed.length === 1 && !restartsCount(first.section)) {
    if (systemOf(first.section) !== input.defaultSystem) issues.push(issue(first.section, first.label, 'style'))
    return { frontEntries: 0, restarts, issues }
  }
  const flows = numbered(input, ordinals)
  const found = divisions(first, placed, flows)
  for (const entry of placed) applySection(entry, found, flows, { restarts, issues })
  const numbering = { ...(found.front ? { frontMatter: found.front } : {}), ...(found.body ? { body: found.body } : {}) }
  return { frontEntries: found.frontEntries, numbering, restarts, issues }
}
