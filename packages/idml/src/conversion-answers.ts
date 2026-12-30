// Reads the host's answers at the edge: their shape, then the facts of the file they name.
import type { IdmlAnswers, IdmlFindings, IdmlPartMarker } from './conversion-types.ts'
import { markerKind } from './part-runs.ts'
import { refusal } from './refusal.ts'

function list(values: string[]): string {
  return values.length > 0 ? values.map((value) => JSON.stringify(value)).join(', ') : '(none)'
}

function answerText(value: unknown): string {
  const encoded = JSON.stringify(value)
  return encoded === undefined ? String(value) : encoded
}

type AnswerKind = keyof typeof answerShapes

function answerRefusal(kind: string, value: unknown, accepted: string): never {
  throw refusal(`the ${kind} answer is ${answerText(value)}, which cannot be read`, `answer ${kind} with exactly one of ${accepted}`)
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validParts(value: unknown): boolean {
  if (!record(value) || Object.keys(value).length !== 1) return false
  if (typeof value.master === 'string' || typeof value.paragraphStyle === 'string') return true
  if (value.section === true || value.none === true) return true
  return Array.isArray(value.pages) && value.pages.length > 0 && value.pages.every((page) => typeof page === 'string')
}

function validTitles(value: unknown): boolean {
  if (!record(value) || Object.keys(value).length !== 1) return false
  if (typeof value.paragraphStyle === 'string' || value.firstParagraph === true) return true
  return Array.isArray(value.list) && value.list.every((title) => typeof title === 'string')
}

// One named list of at least one string.
function validNames(key: 'pages' | 'styles'): (value: unknown) => boolean {
  return (value) => {
    if (!record(value) || Object.keys(value).length !== 1) return false
    const names = value[key]
    return Array.isArray(names) && names.length > 0 && names.every((name) => typeof name === 'string')
  }
}

function validStyle(value: unknown): boolean {
  return record(value) && Object.keys(value).length === 1 && typeof value['paragraphStyle'] === 'string'
}

/** What answers each question: the value its candidates and free input take, and how that is checked. */
export const answerShapes = {
  parts: {
    accepts: 'pages',
    valid: validParts,
    accepted: '{ master: string }, { paragraphStyle: string }, { section: true }, { pages: non-empty string[] }, { none: true }',
  },
  titles: { accepts: 'titles', valid: validTitles, accepted: '{ paragraphStyle: string }, { firstParagraph: true }, { list: string[] }' },
  chapterTitles: { accepts: 'paragraphStyle', valid: validStyle, accepted: '{ paragraphStyle: string }' },
  openers: { accepts: 'pages', valid: validNames('pages'), accepted: '{ pages: non-empty string[] }' },
  directions: { accepts: 'styles', valid: validNames('styles'), accepted: '{ styles: non-empty string[] }' },
} as const satisfies Record<keyof IdmlAnswers, { accepts: string; valid: (value: unknown) => boolean; accepted: string }>

function validateAnswerShape(value: unknown): asserts value is IdmlAnswers {
  if (!record(value) || Object.keys(value).some((key) => !Object.hasOwn(answerShapes, key))) {
    throw refusal(
      `the IDML answers are ${answerText(value)}, which cannot be read`,
      `pass an object containing only ${Object.keys(answerShapes).join(', ')} answers`,
    )
  }
  for (const [kind, shape] of Object.entries(answerShapes)) {
    if (value[kind] !== undefined && !shape.valid(value[kind])) answerRefusal(kind, value[kind], shape.accepted)
  }
  if (value.titles !== undefined && value.parts === undefined)
    throw refusal(`the titles answer is ${answerText(value.titles)}, but there is no parts answer`, 'answer parts before answering titles')
}

type MarkerKind = ReturnType<typeof markerKind>

const markerValidators: Record<MarkerKind, (findings: IdmlFindings, marker: IdmlPartMarker) => void> = {
  master: (findings, marker) => {
    const name = 'master' in marker ? marker.master : ''
    if (!findings.masters.some((master) => master.name === name))
      throw refusal(
        `the IDML has no master spread named ${JSON.stringify(name)}; it has ${list(findings.masters.map((master) => master.name))}`,
        'answer parts with a master the file holds',
      )
  },
  paragraphStyle: (findings, marker) => {
    requireParagraphStyle(findings, 'parts', 'paragraphStyle' in marker ? marker.paragraphStyle : '')
  },
  section: (findings) => {
    if (findings.sections.length === 0) throw refusal('the IDML has no sections', 'choose a parts marker the file holds')
  },
  pages: (findings, marker) => {
    const pages = 'pages' in marker ? marker.pages : []
    const known = new Set(findings.pages.map((page) => page.name))
    const unknown = pages.filter((page) => !known.has(page))
    if (unknown.length > 0)
      throw refusal(
        `the parts answer names unknown pages ${list(unknown)}; the IDML has ${list([...known])}`,
        'answer parts with pages the file holds',
      )
  },
  none: () => {},
}

function validateAnswers(findings: IdmlFindings, answers: IdmlAnswers): void {
  const parts = answers.parts
  if (parts) markerValidators[markerKind(parts)](findings, parts)
  const titles = answers.titles
  if (titles && 'paragraphStyle' in titles) requireParagraphStyle(findings, 'titles', titles.paragraphStyle)
  if (answers.chapterTitles) requireParagraphStyle(findings, 'chapterTitles', answers.chapterTitles.paragraphStyle)
}

function requireParagraphStyle(findings: IdmlFindings, kind: AnswerKind, name: string): void {
  if (findings.paragraphStyles.some((style) => style.name === name)) return
  throw refusal(
    `the IDML has no paragraph style named ${JSON.stringify(name)}; it has ${list(findings.paragraphStyles.map((style) => style.name))}`,
    `answer ${kind} with a paragraph style the file holds`,
  )
}

function requireOpenerPages(candidates: readonly string[], pages: readonly string[]): void {
  const unknown = pages.filter((page) => !candidates.includes(page))
  if (unknown.length === 0) return
  throw refusal(
    `the openers answer names pages ${list(unknown)} where no chapter opens with art; such pages are ${list([...candidates])}`,
    'answer openers with pages where a chapter opens with art',
  )
}

function requireDirectionStyles(candidates: readonly string[], styles: readonly string[]): void {
  const unknown = styles.filter((style) => !candidates.includes(style))
  if (unknown.length === 0) return
  throw refusal(
    `the directions answer names styles ${list(unknown)} that no text uses; the styles in use are ${list([...candidates])}`,
    'answer directions with paragraph or character styles the file uses',
  )
}

/** The names the file offers the questions whose candidates the findings do not hold. */
export interface AnswerCandidates {
  openerPages: readonly string[]
  directionStyles: readonly string[]
}

export function readAnswers(findings: IdmlFindings, value: unknown, candidates: AnswerCandidates): IdmlAnswers {
  validateAnswerShape(value)
  validateAnswers(findings, value)
  if (value.openers) requireOpenerPages(candidates.openerPages, value.openers.pages)
  if (value.directions) requireDirectionStyles(candidates.directionStyles, value.directions.styles)
  return value
}
