// Features the document has no carrier for, listed by name.
import { isApproximatedComposer } from './composition-style.ts'
import type { ParsedPart } from './parse-parts.ts'
import type { ReportCollector } from './report.ts'
import type { IdmlStyle } from './types.ts'
import { attribute, elements, localName } from './xml.ts'

// A body page that changes one master item on itself has nowhere to carry the change.
function reportMasterOverrides(parts: ParsedPart[], report: ReportCollector): void {
  const spreads = parts.flatMap((part) => part.all).filter((element) => localName(element.name) === 'Spread')
  for (const page of spreads.flatMap((spread) => elements(spread, 'Page'))) {
    const id = attribute(page, 'Self')
    if (id && attribute(page, 'OverrideList')?.trim()) report.unmappedFeature('masterItemOverride', id)
  }
}

export function reportUnmappedFeatures(parts: ParsedPart[], styles: IdmlStyle[], report: ReportCollector): void {
  for (const part of parts) {
    for (const element of part.all) {
      const composer = attribute(element, 'Composer')
      if (composer && isApproximatedComposer(composer)) report.unmappedFeature('composer', composer)
      const alternateLayout = attribute(element, 'AlternateLayout')
      if (alternateLayout && !alternateLayout.startsWith('$ID/')) report.unmappedFeature('alternateLayout', alternateLayout)
    }
  }
  for (const style of styles) {
    if (style.kind === 'object' && !style.name.startsWith('$ID/')) report.unmappedFeature('objectStyle', style.name)
  }
  reportMasterOverrides(parts, report)
}
