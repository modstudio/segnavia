import type { Element } from 'domhandler'
import type { ReportCollector } from './report.ts'
import { localName } from './xml.ts'

export const SHAPE_ELEMENTS = ['Polygon', 'Rectangle', 'Oval', 'GraphicLine'] as const
export const GRAPHIC_ELEMENTS = ['Image', 'PDF', 'EPS', 'ImportedPage', 'SVG'] as const
/** The page items, whose layer and visibility a group or shape passes to what it holds. */
export const PAGE_ITEM_ELEMENTS: ReadonlySet<string> = new Set(['Group', 'TextFrame', ...SHAPE_ELEMENTS])

// Mapped elements whose contents are read with them.
const RESOURCE_ELEMENTS = [
  'ParagraphStyle',
  'CharacterStyle',
  'TableStyle',
  'CellStyle',
  'Color',
  'Section',
  'Layer',
  'Condition',
  'ConditionSet',
]
const READ_WHOLE = new Set([...RESOURCE_ELEMENTS, 'ObjectStyle'])

const MAPPED_ELEMENTS = new Set([
  ...RESOURCE_ELEMENTS,
  'Document',
  'DocumentPreference',
  'MarginPreference',
  'MasterSpread',
  'Spread',
  'Page',
  'Story',
  'TextFrame',
  'TextPath',
  'Group',
  ...SHAPE_ELEMENTS,
  ...GRAPHIC_ELEMENTS,
  'Link',
  'TextFramePreference',
  'PathGeometry',
  'GeometryPathType',
  'PathPointArray',
  'PathPointType',
  'Styles',
  'Graphic',
  'RootParagraphStyleGroup',
  'ParagraphStyleGroup',
  'RootCharacterStyleGroup',
  'CharacterStyleGroup',
  'RootTableStyleGroup',
  'TableStyleGroup',
  'RootCellStyleGroup',
  'CellStyleGroup',
  'AnchoredObjectSetting',
  'TextVariable',
  'MatchCharacterStylePreference',
  'Properties',
])

function insideMappedResource(element: Element): boolean {
  let parent = element.parent
  while (parent && 'name' in parent) {
    if (READ_WHOLE.has(localName(parent.name))) return true
    parent = parent.parent
  }
  return false
}

export function collectUnsupportedElements(parts: { name: string; all: Element[] }[], report: ReportCollector): Map<string, number> {
  for (const part of parts) {
    if (part.name.startsWith('Stories/')) continue
    for (const element of part.all) {
      const name = localName(element.name)
      if (!MAPPED_ELEMENTS.has(name) && !insideMappedResource(element)) report.add(report.unsupportedElements, name, part.name)
    }
  }
  return report.unsupportedElements
}
