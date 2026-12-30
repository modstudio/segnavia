// Reads the file's conditions, condition sets and layers.
import { type Element, isTag } from 'domhandler'
import type { ParsedPart } from './parse-parts.ts'
import type { IdmlCondition, IdmlConditional, IdmlConditionSet, IdmlLayer } from './types.ts'
import { attribute, boolAttribute, localName, propertyElements, textContent } from './xml.ts'

const listItems = (element: Element): Element[] =>
  element.children.filter((child): child is Element => isTag(child) && localName(child.name) === 'ListItem')

// Each entry of `SetConditions` is a pair: the condition, then whether the set shows it.
function setConditions(element: Element): IdmlConditionSet['conditions'] {
  const list = propertyElements(element).find((child) => localName(child.name) === 'SetConditions')
  return (list ? listItems(list) : []).flatMap((entry) => {
    const [id, visible] = listItems(entry).map(textContent)
    return id ? [{ id, visible: visible !== 'false' }] : []
  })
}

function named<Value>(parts: ParsedPart[], kind: string, read: (element: Element, id: string, name: string) => Value): Value[] {
  return parts.flatMap((part) =>
    part.all.flatMap((element) => {
      if (localName(element.name) !== kind) return []
      const id = attribute(element, 'Self')
      return id ? [read(element, id, attribute(element, 'Name') ?? id)] : []
    }),
  )
}

export function parseConditional(parts: ParsedPart[]): IdmlConditional {
  return {
    conditions: named(parts, 'Condition', (element, id, name): IdmlCondition => {
      return { id, name, visible: boolAttribute(element, 'Visible', true) }
    }),
    conditionSets: named(parts, 'ConditionSet', (element, id, name): IdmlConditionSet => {
      return { id, name, conditions: setConditions(element) }
    }),
    layers: named(parts, 'Layer', (element, id, name): IdmlLayer => {
      return { id, name, visible: boolAttribute(element, 'Visible', true), printable: boolAttribute(element, 'Printable', true) }
    }),
  }
}
