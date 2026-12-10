import type { ResolvedBookPageGeometry } from './book-page-geometry.ts'
import { sameBookPageGeometry } from './book-page-geometry.ts'
import type { BookOpens } from './book-section.ts'
import type { SectionNumbering } from './folio.ts'
import type { ParentRules } from './parent-rules.ts'

export interface SectionOpensFact {
  id: string
  title?: string
  path: (string | number)[]
  sequence: string
  flowing: boolean
  opens?: BookOpens
  numbering?: SectionNumbering
  parentRules?: ParentRules
  pageGeometry?: string
  geometry?: ResolvedBookPageGeometry
  subject?: 'Section' | 'Part'
}

export interface SectionOpensIssue {
  path: (string | number)[]
  message: string
}

export const CONTINUE_OPENS_REMEDY = 'use another opens value to clear this refusal'

function label(section: SectionOpensFact): string {
  return section.title ?? section.id
}

function subject(section: SectionOpensFact): string {
  return section.subject ?? 'Section'
}

function continuityIssue(section: SectionOpensFact, before: SectionOpensFact | undefined, name: string): SectionOpensIssue | undefined {
  if (!before)
    return {
      path: [...section.path, 'opens'],
      message:
        `${subject(section)} "${name}" (${section.id}) opens with continue but is first in its division or part; ` +
        `${CONTINUE_OPENS_REMEDY}.`,
    }
  if (!section.flowing || !before.flowing)
    return {
      path: [...section.path, 'opens'],
      message:
        `${subject(section)} "${name}" (${section.id}) opens with continue but it or the preceding section has no flow to join; ` +
        'use another opens value to clear this refusal.',
    }
  if (sameBookPageGeometry(section.geometry, before.geometry)) return undefined
  const beforeName = before.geometry?.name ?? 'the preceding geometry'
  const currentName = section.geometry?.name ?? section.pageGeometry ?? 'the section geometry'
  return {
    path: [...section.path, 'opens'],
    message:
      `${subject(section)} "${name}" (${section.id}) opens with continue but its resolved page geometry ` +
      `${JSON.stringify(currentName)} differs from the preceding section's ${JSON.stringify(beforeName)}; ` +
      'use the same geometry, or another opens value to clear this refusal.',
  }
}

export function sectionOpensIssues(sections: readonly SectionOpensFact[]): SectionOpensIssue[] {
  const previous = new Map<string, SectionOpensFact>()
  const issues: SectionOpensIssue[] = []
  for (const section of sections) {
    const before = previous.get(section.sequence)
    previous.set(section.sequence, section)
    if (section.opens !== 'continue') continue
    const name = label(section)
    const opensIssue = continuityIssue(section, before, name)
    if (opensIssue !== undefined) issues.push(opensIssue)
    if (section.numbering !== undefined) {
      issues.push({
        path: [...section.path, 'numbering'],
        message:
          `${subject(section)} "${name}" (${section.id}) opens with continue and sets numbering, but a continuing section has no ` +
          'first page to count or restart; remove numbering or use another opens value to clear this refusal.',
      })
    }
    if (section.parentRules !== undefined) {
      issues.push({
        path: [...section.path, 'parentRules'],
        message:
          `${subject(section)} "${name}" (${section.id}) opens with continue and sets parentRules, but a continuing section has no ` +
          'first page to dress; remove parentRules or use another opens value to clear this refusal.',
      })
    }
  }
  return issues
}
