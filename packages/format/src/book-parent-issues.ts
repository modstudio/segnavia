import {
  type BookDivisions,
  type BookItem,
  type BookTemplate,
  bookSections,
  isDesignedSection,
  isTemplatedSection,
  type TemplatedSection,
} from './book-section.ts'
import { defined } from './closed-object.ts'
import { REGION_NAME } from './parent-regions.ts'
import { type ParentRules, parentRuleIssues, renamedParentRulesFieldIssue } from './parent-rules.ts'
import { BOOK_PARENT_NAMES, type ParentPage, parentListIssues } from './printed-pages.ts'
import { plainText } from './text-run.ts'

const regionNameClear = 'use a letter followed by letters, digits, hyphens or underscores to clear this refusal'

interface NamedSection {
  label: string
  path: (string | number)[]
  parentRules?: ParentRules
  legacyParents?: unknown
  templated?: TemplatedSection
}

interface Issue {
  path: (string | number)[]
  message: string
}

function namedSections(book: BookDivisions): NamedSection[] {
  return bookSections(book).map(
    ({ entry, path }): NamedSection =>
      defined({
        label: entry.title === undefined ? path.join('.') : plainText(entry.title),
        path,
        parentRules: entry.parentRules,
        legacyParents: entry.parents,
        templated: isTemplatedSection(entry) ? entry : undefined,
      }),
  )
}

function hasKind(book: BookDivisions, match: (entry: BookItem) => boolean): boolean {
  return bookSections(book).some(({ entry }) => match(entry))
}

function namedParentRuleIssues(label: string, path: (string | number)[], rules: ParentRules | undefined, known: Set<string>): Issue[] {
  if (!rules) return []
  return parentRuleIssues(rules, known, [...path, 'parentRules']).map((issue) => ({ ...issue, message: `${label} ${issue.message}` }))
}

function templateListIssues(templates: BookTemplate[], knownParents: Set<string>): Issue[] {
  const issues: Issue[] = []
  const seen = new Set<string>()
  templates.forEach((template, index) => {
    const path = ['templates', index]
    if (!REGION_NAME.test(template.name)) {
      issues.push({ path: [...path, 'name'], message: `template "${template.name}" is not an HTML name token; ${regionNameClear}` })
    }
    if (seen.has(template.name)) {
      issues.push({
        path: [...path, 'name'],
        message: `template "${template.name}" is duplicated; give every template a unique name to clear this refusal`,
      })
    }
    seen.add(template.name)
    if (template.parents !== undefined) issues.push(renamedParentRulesFieldIssue('template field parents', [...path, 'parents']))
    issues.push(...namedParentRuleIssues(`template ${template.name}`, path, template.parentRules, knownParents))
  })
  return issues
}

function templatedPageIssues(section: NamedSection, knownTemplates: Set<string>): Issue[] {
  const entry = section.templated
  if (!entry) return []
  const issues: Issue[] = []
  if (!knownTemplates.has(entry.template)) {
    const remedy = 'add that template or name an existing one to clear this refusal'
    issues.push({
      path: [...section.path, 'template'],
      message: `section ${section.label} names unknown template "${entry.template}"; ${remedy}`,
    })
  }
  entry.pages.forEach((page, index) => {
    if (page.template !== undefined && !knownTemplates.has(page.template)) {
      issues.push({
        path: [...section.path, 'pages', index, 'template'],
        message:
          `section ${section.label} page ${String(index + 1)} names unknown template "${page.template}"; add that template or name an ` +
          `existing one to clear this refusal`,
      })
    }
    for (const key of Object.keys(page.regions)) {
      if (REGION_NAME.test(key)) continue
      issues.push({
        path: [...section.path, 'pages', index, 'regions', key],
        message: `section ${section.label} page ${String(index + 1)} region "${key}" is not an HTML name token; ${regionNameClear}`,
      })
    }
  })
  return issues
}

export function bookParentIssues(
  book: BookDivisions & {
    mode: 'continuous' | 'paginated'
    parentPages: ParentPage[]
    parentRules?: ParentRules | undefined
    templates: BookTemplate[]
  },
): Issue[] {
  const issues: Issue[] = []
  if (book.mode === 'continuous' && hasKind(book, isDesignedSection)) {
    issues.push({ path: ['mode'], message: "designed sections print in paginated mode; set mode: 'paginated' to clear this refusal" })
  }
  if (book.mode === 'continuous' && hasKind(book, isTemplatedSection)) {
    issues.push({ path: ['mode'], message: "templated sections print in paginated mode; set mode: 'paginated' to clear this refusal" })
  }
  issues.push(...parentListIssues(book.parentPages, { path: ['parentPages'], known: Object.values(BOOK_PARENT_NAMES) }))
  const knownParents = new Set<string>([...Object.values(BOOK_PARENT_NAMES), ...book.parentPages.map((parent) => parent.name)])
  issues.push(...namedParentRuleIssues('book', [], book.parentRules, knownParents))
  issues.push(...templateListIssues(book.templates, knownParents))
  const knownTemplates = new Set(book.templates.map((template) => template.name))
  for (const section of namedSections(book)) {
    if (section.legacyParents !== undefined) {
      issues.push(renamedParentRulesFieldIssue('section or part field parents', [...section.path, 'parents']))
    }
    issues.push(...namedParentRuleIssues(`section ${section.label}`, section.path, section.parentRules, knownParents))
    issues.push(...templatedPageIssues(section, knownTemplates))
  }
  return issues
}
