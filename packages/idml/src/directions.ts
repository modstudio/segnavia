// The styles a host names as directions: which the text uses, and how their paragraphs and runs are marked.
import { type DocumentInput, firstStrongDirection, type TextDirection } from '@segnavia/format'
import { hasContent } from '@segnavia/html'
import type { ChildNode } from 'domhandler'
import type { IdmlModel } from './model.ts'
import { styledRanges } from './paragraph-text.ts'
import { findStyle } from './style-chain.ts'
import { isNamedStyle } from './style-inheritance.ts'
import type { StyleMapper } from './styles.ts'
import type { IdmlStyle } from './types.ts'
import { idmlDirection } from './xml.ts'

type StyleKind = 'paragraph' | 'character'

/** A style name the text uses, and the kinds of style that carry it. */
export interface DirectionStyle {
  name: string
  kinds: StyleKind[]
}

export function usedDirectionStyles(model: IdmlModel): DirectionStyle[] {
  const styles = model.styles ?? []
  const used = new Map<string, Set<StyleKind>>()
  const use = (id: string, kind: StyleKind): void => {
    const style = findStyle(styles, id, kind)
    if (style && isNamedStyle(style)) used.set(style.name, (used.get(style.name) ?? new Set()).add(kind))
  }
  for (const range of model.stories.flatMap((story) => styledRanges(story.root))) {
    use(range.style, 'paragraph')
    for (const id of range.characterStyles) use(id, 'character')
  }
  return [...used].map(([name, kinds]) => ({ name, kinds: [...kinds] }))
}

/** A run's stated direction, else its own first strong letter, else its paragraph's. */
export function runDirection(character: Record<string, string>, text: string, paragraph: TextDirection): TextDirection {
  return idmlDirection(character['CharacterDirection']) ?? firstStrongDirection(text) ?? paragraph
}

export class DirectionMarks {
  private readonly styles: readonly IdmlStyle[]
  // Direction type name by style id.
  private readonly names = new Map<string, string>()
  private readonly types: NonNullable<DocumentInput['directionTypes']> = []

  constructor(styles: readonly IdmlStyle[], answered: readonly string[], mapper: StyleMapper) {
    this.styles = styles
    for (const wanted of new Set(answered)) {
      for (const style of styles) {
        if (style.name !== wanted || (style.kind !== 'paragraph' && style.kind !== 'character')) continue
        const name = mapper.textStyleName(style.id)
        if (name === undefined) continue
        this.names.set(style.id, name)
        this.types.push({ name, label: style.name, style: name })
      }
    }
  }

  /** The attributes that mark what shows these children, or none where its style is no direction or it shows nothing. */
  attributes(
    id: string | undefined,
    kind: StyleKind,
    children: readonly ChildNode[],
    dir: TextDirection,
  ): Record<string, string> | undefined {
    const style = findStyle(this.styles, id, kind)
    const type = style && this.names.get(style.id)
    if (type === undefined || !children.some(hasContent)) return undefined
    return { 'data-segnavia-role': 'direction', 'data-segnavia-type': type, dir }
  }

  /** The document fields that declare the types and leave each direction where the file sets it. */
  fields(): Pick<DocumentInput, 'directionTypes' | 'directionLayout'> {
    return { directionTypes: this.types, directionLayout: { arrangement: 'flow' } }
  }
}
