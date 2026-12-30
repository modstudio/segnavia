// Features the document has no carrier for, listed by name.
import { isApproximatedComposer } from './composition-style.ts'
import type { ParsedPart } from './parse-parts.ts'
import type { ReportCollector } from './report.ts'
import type { IdmlPage, IdmlStyle } from './types.ts'
import { attribute } from './xml.ts'

// A page that changes one master item on itself has nowhere to carry the change.
function reportMasterOverrides(spreads: { pages: IdmlPage[] }[], report: ReportCollector): void {
  for (const page of spreads.flatMap((spread) => spread.pages)) {
    if (page.overridesMaster) report.unmappedFeature('masterItemOverride', page.id)
  }
}

export function reportUnmappedFeatures(
  parts: ParsedPart[],
  styles: IdmlStyle[],
  spreads: { pages: IdmlPage[] }[],
  report: ReportCollector,
): void {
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
  reportMasterOverrides(spreads, report)
}
