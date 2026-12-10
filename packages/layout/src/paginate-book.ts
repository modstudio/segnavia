import { PAGINATE_BOOK_FILL_FUNCTIONS, fillPage, variablesForPages } from './paginate-book-fill.ts'
import { PAGINATE_COLUMN_FUNCTIONS, paginateColumns } from './paginate-columns.ts'
import { internalWindowEdge, lineExtent } from './paginate-extent.ts'
import { PAGINATE_KEEP_FUNCTIONS, paginateKeeps } from './paginate-keeps.ts'
import { measuredExtentFits } from './paginate-measure.ts'
import { PAGINATE_NOTE_FUNCTIONS, paginateNotes } from './paginate-notes.ts'
import { PAGINATE_SEQUENCE_FUNCTIONS, paginateSequence } from './paginate-sequence.ts'
import type { PaginateBookInput, PaginateBookResult } from './paginate-types.ts'
import { pageSetPoints, paginateVariables, resolveVariablesAcrossPages } from './paginate-variables.ts'
import {
  DESIGNED_PARENT_RULES,
  defaultParentRules,
  FLOWING_PARENT_RULES,
  finalParentSelections,
  finishedPaginateResult,
  finishedPlanParentResult,
  finishedPlanParents,
  initialParentSelection,
  parentRuleMatches,
  selectParent,
  TEMPLATED_PARENT_RULES,
  validatedParentSelection,
} from './parent-selection.ts'
import { pageFace } from './printed-pages.ts'

export { paginateColumns } from './paginate-columns.ts'
export { paginateKeeps } from './paginate-keeps.ts'
export { paginateNotes } from './paginate-notes.ts'
export { paginateSequence } from './paginate-sequence.ts'
export { paginateVariables, resolveVariablesAcrossPages } from './paginate-variables.ts'

function paginateBookWithPageFace(
  input: PaginateBookInput,
  faceOf: (index: number, direction: 'ltr' | 'rtl') => { face: 'recto' | 'verso'; side: 'left' | 'right' },
  paginate: typeof paginateSequence,
): PaginateBookResult {
  const pageFiller = (
    ...args: Parameters<typeof fillPage> extends [unknown, ...infer Rest] ? Rest : never
  ): ReturnType<typeof fillPage> => fillPage(input, ...args)
  return variablesForPages(input, paginate(input, pageFiller, faceOf))
}

export function paginateBook(input: PaginateBookInput): PaginateBookResult {
  return paginateBookWithPageFace(input, pageFace, paginateSequence)
}

export const PAGINATE_FUNCTIONS = [
  measuredExtentFits,
  lineExtent,
  internalWindowEdge,
  ...PAGINATE_COLUMN_FUNCTIONS,
  paginateColumns,
  ...PAGINATE_NOTE_FUNCTIONS,
  paginateNotes,
  ...PAGINATE_KEEP_FUNCTIONS,
  paginateKeeps,
  pageSetPoints,
  paginateVariables,
  resolveVariablesAcrossPages,
  parentRuleMatches,
  selectParent,
  initialParentSelection,
  validatedParentSelection,
  finalParentSelections,
  finishedPlanParents,
  finishedPlanParentResult,
  finishedPaginateResult,
  ...PAGINATE_BOOK_FILL_FUNCTIONS,
]

const EMBEDDED_PARENT_RULE_LISTS = [
  ['FLOWING_PARENT_RULES', FLOWING_PARENT_RULES],
  ['TEMPLATED_PARENT_RULES', TEMPLATED_PARENT_RULES],
  ['DESIGNED_PARENT_RULES', DESIGNED_PARENT_RULES],
] as const

export function paginateScript(): string {
  const defaultLists = EMBEDDED_PARENT_RULE_LISTS.map(([name, rules]) => `var ${name}=${JSON.stringify(rules)};`).join('')
  const embeddedDefaults = "function defaultParentRules(kind,role){" +
    "if(kind==='fixed'&&role!=='body')return DESIGNED_PARENT_RULES;" +
    "if(kind==='fixed')return TEMPLATED_PARENT_RULES;return FLOWING_PARENT_RULES;}"
  const sequenceFunctions = PAGINATE_SEQUENCE_FUNCTIONS.map((fn) => fn.toString()).join('\n')
  const defaultAlias = defaultParentRules.name === 'defaultParentRules' ? '' : `var ${defaultParentRules.name}=defaultParentRules;\n`
  const selectAlias = selectParent.name === 'selectParent' ? '' : `var selectParent=${selectParent.name};\n`
  return `${defaultLists}${embeddedDefaults}${defaultAlias}` +
    `var pageFace=${pageFace.toString()};var ${pageFace.name}=pageFace;\n` +
    `${PAGINATE_FUNCTIONS.map((fn) => fn.toString()).join('\n')}\n${selectAlias}` +
    `${sequenceFunctions}\nvar paginateSequence=${paginateSequence.toString()};\n` +
    `var paginateBookWithPageFace=${paginateBookWithPageFace.toString()};` +
    'var paginateBook=function(input){return paginateBookWithPageFace(input,pageFace,paginateSequence);};' +
    `var ${paginateBook.name}=paginateBook;`
}
