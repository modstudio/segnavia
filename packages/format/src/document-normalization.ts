import { includes } from './closed-object.ts'
import type { DocumentShapeValue } from './document.ts'
import { SECTION_CONTENTS_DEFAULT } from './document-book-items.ts'
import type { DocumentNode as DocumentNodeValue } from './document-nodes.ts'
import { DOCUMENT_PROFILES } from './document-profile.ts'
import { DEFAULT_OUTLINE_DEPTH } from './outline.ts'

export function defaultSectionContents(nodes: DocumentNodeValue[], enabled: boolean): DocumentNodeValue[] {
  return nodes.map((node) => {
    if (!('children' in node) || node.children === undefined) return node
    const children = defaultSectionContents(node.children, enabled)
    if (node.type === 'section' && enabled && node.contents === undefined) return { ...node, contents: SECTION_CONTENTS_DEFAULT, children }
    return { ...node, children }
  })
}

export function normalizedDocument(document: DocumentShapeValue): DocumentShapeValue {
  const profile = DOCUMENT_PROFILES[document.kind]
  const withSectionDefaults = {
    ...document,
    ...((document.kind === 'book' || document.kind === 'printed') && document.outline === undefined
      ? { outline: { depth: DEFAULT_OUTLINE_DEPTH } }
      : {}),
    children: defaultSectionContents(document.children, includes(profile.sectionFields, 'contents')),
  }
  const withScripts =
    withSectionDefaults.settings === undefined || !includes(profile.settings, 'scripts')
      ? withSectionDefaults
      : { ...withSectionDefaults, settings: { scripts: 'refuse' as const, ...withSectionDefaults.settings } }
  if (!profile.canonicalChildren) return withScripts
  const children = profile.canonicalChildren.flatMap((type) => withScripts.children.filter((node) => node.type === type))
  return { ...withScripts, children }
}
