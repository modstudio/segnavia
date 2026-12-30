// Which conditions a paragraph and each thing inside it carry.
import { CONDITION_ATTRIBUTE } from '@segnavia/format'
import { Element, type Text } from 'domhandler'
import { type ConditionMapper, conditionAttributes } from './conditions.ts'
import { rangeAttributes, type StoryToken, showsNothing } from './story-tokens.ts'
import type { IdmlTextNode } from './types.ts'

type Held = Pick<StoryToken, 'character' | 'location'>

export type TokenConditions = (token: Held) => string[]

export function tokenConditions(range: IdmlTextNode, mapper: ConditionMapper | undefined): TokenConditions {
  return (token) => {
    const value = rangeAttributes(token.character)['AppliedConditions'] ?? rangeAttributes(range)['AppliedConditions']
    return mapper?.applied(value, token.character?.location ?? token.location) ?? []
  }
}

/**
 * A paragraph is left out only when everything in it, its closing break included, is conditional,
 * and is shown when any of it is. Inside it, only what differs from the paragraph is marked.
 */
export function paragraphConditions(
  tokens: StoryToken[],
  end: StoryToken | undefined,
  conditionsOf: TokenConditions,
): { attributes: Record<string, string>; own: TokenConditions } {
  const held = [...tokens.filter((token) => !showsNothing([token])), ...(end ? [end] : [])].map(conditionsOf)
  const names = held.every((entry) => entry.length > 0) ? [...new Set(held.flat())] : []
  const shared = names.join(' ')
  return {
    attributes: conditionAttributes(names),
    own: (token) => {
      const own = conditionsOf(token)
      return own.join(' ') === shared ? [] : own
    },
  }
}

/** Marks the nodes, wrapping them where they are not one unmarked element. */
export function conditioned<Node extends Text | Element>(nodes: Node[], names: readonly string[]): (Node | Element)[] {
  if (names.length === 0 || nodes.length === 0) return nodes
  const [only, ...rest] = nodes
  if (rest.length === 0 && only instanceof Element && !(CONDITION_ATTRIBUTE in only.attribs)) {
    Object.assign(only.attribs, conditionAttributes(names))
    return nodes
  }
  return [new Element('span', conditionAttributes(names), nodes)]
}
