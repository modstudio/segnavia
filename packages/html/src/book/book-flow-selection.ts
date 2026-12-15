import { continuingFlowRoots } from './book-continue.ts'
import type { BuiltSection } from './book-held.ts'

export function selectedFlowRoots(sections: BuiltSection[], flowIds?: ReadonlySet<string>): BuiltSection[] {
  return continuingFlowRoots(sections).filter(
    (section) => flowIds === undefined || flowIds.has(section.node.attribs['data-segnavia-flow'] ?? ''),
  )
}
