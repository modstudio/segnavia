// The inline nodes one token becomes: styled text, or page furniture.
import { headTemplatePlacement, type TextDirection } from '@segnavia/format'
import { Element, Text } from 'domhandler'
import { type DirectionMarks, runDirection } from './directions.ts'
import type { ReportCollector } from './report.ts'
import { rangeAttributes, type StoryToken } from './story-tokens.ts'
import type { StyleMapper } from './styles.ts'
import type { IdmlTextNode, IdmlTextVariable } from './types.ts'

function classes(...values: (string | undefined)[]): string | undefined {
  const joined = values.filter(Boolean).join(' ')
  return joined || undefined
}

function textNodes(value: string): (Text | Element)[] {
  const pieces = value.split('\u2028')
  const result: (Text | Element)[] = []
  for (const [index, piece] of pieces.entries()) {
    if (piece) result.push(new Text(piece))
    if (index < pieces.length - 1) result.push(new Element('br', {}, []))
  }
  return result
}

export function contentNodes(
  token: StoryToken,
  styles: StyleMapper,
  direction: TextDirection,
  directions?: DirectionMarks,
): (Text | Element)[] {
  const character = token.character
  const characterAttributes = rangeAttributes(character)
  const characterStyle = characterAttributes.AppliedCharacterStyle
  const characterBase = styles.flattened(characterStyle, 'character')
  const styleClass = styles.styleClass(characterStyle, 'character')
  const localClass = styles.overrideClass(characterAttributes, characterBase, direction, character?.location ?? token.location)
  const nodes = textNodes(token.text ?? '')
  const classValue = classes(styleClass, localClass)
  const dir = runDirection(characterAttributes, token.text ?? '', direction)
  const mark = directions?.attributes(characterStyle, 'character', nodes, dir)
  if (!classValue && !mark) return nodes
  return [new Element('span', { ...(classValue ? { class: classValue } : {}), ...mark }, nodes)]
}

export function matchedVariable(character: IdmlTextNode | undefined, variables: IdmlTextVariable[]): IdmlTextVariable | undefined {
  const style = character ? rangeAttributes(character).AppliedCharacterStyle : undefined
  return variables.find((variable) => variable.appliedCharacterStyle === style)
}

function furnitureClass(token: StoryToken, styles: StyleMapper, direction: TextDirection): string | undefined {
  const characterAttributes = rangeAttributes(token.character)
  const characterStyle = characterAttributes.AppliedCharacterStyle
  return classes(
    styles.styleClass(characterStyle, 'character'),
    styles.overrideClass(
      characterAttributes,
      styles.flattened(characterStyle, 'character'),
      direction,
      token.character?.location ?? token.location,
    ),
  )
}

function markNode(variable: IdmlTextVariable, className: string | undefined): Element | undefined {
  const pick = variable.searchStrategy === 'LastOnPage' ? 'last' : 'first'
  return new Element(
    'span',
    {
      ...headTemplatePlacement(`idml:${variable.name}:${pick}`),
      ...(className ? { class: className } : {}),
    },
    [],
  )
}

export function furnitureNode(
  token: StoryToken,
  variables: IdmlTextVariable[],
  master: boolean,
  styles: StyleMapper,
  direction: TextDirection,
  report: ReportCollector,
): Element | undefined {
  const className = furnitureClass(token, styles, direction)
  if (token.kind === 'processing-instruction') {
    if (master && /\bACE\s+18\b/.test(token.text ?? '')) {
      return new Element('span', { ...headTemplatePlacement('segnavia:folio'), ...(className ? { class: className } : {}) }, [])
    }
    report.add(report.unsupportedSpecialCharacters, token.text ?? 'processing instruction', token.location)
    return undefined
  }
  if (token.kind !== 'variable') return undefined
  const variable = variables.find((candidate) => candidate.id === token.variable)
  if (master && variable) return markNode(variable, className)
  report.add(
    report.unsupportedElements,
    variable ? `TextVariable:${variable.name}` : `TextVariableInstance:${token.variable ?? 'unknown'}`,
    token.location,
  )
  return undefined
}
