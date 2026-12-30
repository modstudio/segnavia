// What a story's rendered paragraphs hold that the rest of the document has to declare.
import { type HeadTemplate, headTemplatePlacement, type TextVariable } from '@segnavia/format'
import serialize from 'dom-serializer'
import { Element } from 'domhandler'
import type { IdmlTextVariable } from './types.ts'

const FOLIO = Object.entries(headTemplatePlacement('segnavia:folio'))

const holdsFolio = (node: Element): boolean =>
  FOLIO.every(([name, value]) => node.attribs[name] === value) ||
  node.children.some((child) => child instanceof Element && holdsFolio(child))

const pickOf = (variable: IdmlTextVariable) => (variable.searchStrategy === 'LastOnPage' ? 'last' : 'first')

export interface StoryFacts {
  variables: TextVariable[]
  headTemplates: HeadTemplate[]
  /** Whether the paragraphs hold a page number. */
  folio: boolean
}

export function storyFacts(paragraphs: Element[], textVariables: IdmlTextVariable[], master: boolean): StoryFacts {
  const written = paragraphs.map((paragraph) => serialize(paragraph))
  const holding = (mark: (variable: IdmlTextVariable) => string) =>
    textVariables.filter((variable) => written.some((html) => html.includes(mark(variable))))
  const used = holding((variable) => `data-variable="${variable.name}"`)
  const placed = master ? holding((variable) => `idml:${variable.name}:`) : []
  const variables = [...used, ...placed].map((variable): [string, TextVariable] => [
    variable.name,
    { name: variable.name, kind: 'text', from: 'content', pick: pickOf(variable) },
  ])
  return {
    folio: paragraphs.some(holdsFolio),
    variables: [...new Map(variables).values()],
    headTemplates: placed.map((variable) => ({
      name: `idml:${variable.name}:${pickOf(variable)}`,
      parts: [{ variable: variable.name }],
      separator: '',
      dropEmpty: true,
      collapseEqual: true,
    })),
  }
}
