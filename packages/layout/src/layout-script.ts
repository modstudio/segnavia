import {
  bookVariablePageNumbers,
  COMPOSER_CUSTOM_PROPERTY,
  COMPOSER_VALUES,
  divisionPrints,
  fingerprintScript,
  folioScript,
  HYPHENATE_CUSTOM_PROPERTY,
  LIBRARY_VARIABLES,
  metaVariableValue,
  parseWordSpacing,
  readCompositionStyleWith,
  STANDARD_META_FIELD_READERS,
  textVariableValue,
  validWordSpacing,
  variableValue,
  WORD_SPACING_CUSTOM_PROPERTY,
  withLibraryEntries,
} from '@segnavia/format'
import { bookPlanDocumentNumbers } from './book-plan-document-numbers.ts'
import { bookPlanFolios } from './book-plan-folios.ts'
import { convergeLayout } from './converge-layout.ts'
import { headTemplateScript } from './head-template.ts'
import { hyphenationScript } from './hyphenate.ts'
import { breakLinesScript } from './line-break.ts'
import { numberLinesScript } from './line-numbers.ts'
import { measurementsWithBreaks } from './measurement-breaks.ts'
import { paginateScript } from './paginate-book.ts'
import { numberVariableValue, pagesWithNumberVariables, planBookScript } from './plan-book.ts'
import { savedPlanScript } from './plan-save.ts'
import { planPrintedPages } from './printed-pages.ts'
import { placeSideNotesScript } from './side-notes.ts'

function stableAlias(name: string, implementation: { name: string }): string {
  return implementation.name === name ? '' : `var ${name}=${implementation.name};`
}

export function layoutScript(): string {
  return `${breakLinesScript()}
${hyphenationScript()}
var COMPOSER_CUSTOM_PROPERTY=${JSON.stringify(COMPOSER_CUSTOM_PROPERTY)};
var WORD_SPACING_CUSTOM_PROPERTY=${JSON.stringify(WORD_SPACING_CUSTOM_PROPERTY)};
var HYPHENATE_CUSTOM_PROPERTY=${JSON.stringify(HYPHENATE_CUSTOM_PROPERTY)};
var COMPOSER_VALUES=${JSON.stringify(COMPOSER_VALUES)};
${validWordSpacing.toString()}
var parseWordSpacing=${parseWordSpacing.toString()};
${readCompositionStyleWith.toString()}
var readCompositionStyle=function(properties){return ${readCompositionStyleWith.name}(
  properties,COMPOSER_CUSTOM_PROPERTY,COMPOSER_VALUES,WORD_SPACING_CUSTOM_PROPERTY,
  HYPHENATE_CUSTOM_PROPERTY,parseWordSpacing
)};
${paginateScript()}
${numberLinesScript()}
${placeSideNotesScript()}
${headTemplateScript()}
${fingerprintScript()}
${savedPlanScript()}
${measurementsWithBreaks.toString()}
${stableAlias('measurementsWithBreaks', measurementsWithBreaks)}
${folioScript()}
${planPrintedPages.toString()}
${stableAlias('planPrintedPages', planPrintedPages)}
${divisionPrints.toString()}
${bookPlanFolios.toString()}
${stableAlias('bookPlanFolios', bookPlanFolios)}
${bookVariablePageNumbers.toString()}
${bookPlanDocumentNumbers.toString()}
${stableAlias('bookPlanDocumentNumbers', bookPlanDocumentNumbers)}
${textVariableValue.toString()}
var STANDARD_META_FIELD_READERS={${Object.entries(STANDARD_META_FIELD_READERS)
    .map(([field, reader]) => `${JSON.stringify(field)}:${reader.toString()}`)
    .join(',')}};
${metaVariableValue.toString()}
${variableValue.toString()}
${withLibraryEntries.toString()}
${stableAlias('withLibraryEntries', withLibraryEntries)}
var LIBRARY_VARIABLES=${JSON.stringify(LIBRARY_VARIABLES)};
${numberVariableValue.toString()}
${pagesWithNumberVariables.toString()}
${planBookScript()}
${convergeLayout.toString()}
${stableAlias('convergeLayout', convergeLayout)}`
}
