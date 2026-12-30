export { idmlAssetFrom } from './asset-from-placement.ts'
export { IDML_FONT_WEIGHTS, idmlFontStyle } from './fonts.ts'
export { type IdmlImportReport, type IdmlImportResult, importIdml, inspectIdml } from './import.ts'
export {
  IDML_LIMITS,
  MAX_IDML_ENTRIES,
  MAX_IDML_PACKAGE_BYTES,
  MAX_IDML_PART_BYTES,
  MAX_IDML_TOTAL_INFLATED_BYTES,
  MAX_IDML_XML_DEPTH,
} from './limits.ts'
export type {
  IdmlDocumentPreferences,
  IdmlMasterSpread,
  IdmlModel,
  IdmlPage,
  IdmlSection,
  IdmlSpread,
  IdmlStory,
} from './model.ts'
export type {
  IdmlFontUse,
  IdmlLinkUse,
  IdmlReportData,
  IdmlSectionNumberingIssue,
  IdmlSectionNumberingReason,
  IdmlWorkaround,
  IdmlWorkaroundPattern,
  IdmlWorkaroundResult,
} from './report.ts'
export type {
  IdmlAnswer,
  IdmlAnswers,
  IdmlAssetMap,
  IdmlCandidate,
  IdmlDirectionsAnswer,
  IdmlFindingPage,
  IdmlFindings,
  IdmlFont,
  IdmlFontMap,
  IdmlImportOptions,
  IdmlInspection,
  IdmlOpenerAnswer,
  IdmlPageUse,
  IdmlPartMarker,
  IdmlPreview,
  IdmlQuestion,
  IdmlStyleAnswer,
  IdmlTitleAnswer,
} from './types.ts'
