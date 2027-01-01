// Every page script the built packages assemble, in every variant that changes
// which functions are embedded. The record step learns what to record from this
// run and the guard repeats it over the recorded packages.

import path from 'node:path'
import { pathToFileURL } from 'node:url'

// Functions that are serialised without any generator here being able to run
// the call: they are recorded by name.
export const UNREACHABLE_PAGE_FUNCTIONS = [{ file: 'frame/dist/notes-layout.js', name: 'paginateNotes' }]

const PLAIN = [
  ['format/dist/document-fingerprint.js', 'fingerprintScript'],
  ['format/dist/folio.js', 'folioScript'],
  ['format/dist/numbering.js', 'numberingScript'],
  ['frame/dist/book-presentation.js', 'embeddedBookPresentationFunctions'],
  ['frame/dist/bridge-cue.js', 'cueBridgeScript'],
  ['frame/dist/bridge-path-fit.js', 'embeddedPathTextFunctions'],
  ['frame/dist/bridge-path-fit.js', 'embeddedPathFitFunctions'],
  ['frame/dist/bridge-path-ink.js', 'embeddedPathInkFunctions'],
  ['frame/dist/bridge-slot-subject.js', 'embeddedSlotSubjectFunctions'],
  ['frame/dist/composer-aligned-lines.js', 'alignedLinesScript'],
  ['frame/dist/composer-aligned-lines.js', 'flowAlignmentScript'],
  ['frame/dist/composer-column-containers.js', 'embeddedComposerColumnContainerFunctions'],
  ['frame/dist/composer-column-pruning.js', 'embeddedComposerColumnPruningFunctions'],
  ['frame/dist/composer-column-refusals.js', 'embeddedComposerColumnRefusalFunctions'],
  ['frame/dist/composer-column-rules.js', 'embeddedComposerColumnRuleFunctions'],
  ['frame/dist/composer-fill.js', 'embeddedComposerFillFunctions'],
  ['frame/dist/composer-fit.js', 'embeddedComposerFitFunctions'],
  ['frame/dist/composer-hj-violations.js', 'embeddedComposerHjViolationFunctions'],
  ['frame/dist/composer-inline-overflow.js', 'embeddedComposerInlineOverflowFunctions'],
  ['frame/dist/composer-line-labels-embed.js', 'embeddedComposerLineLabelFunctions'],
  ['frame/dist/composer-margin-embed.js', 'embeddedComposerMarginFunctions'],
  ['frame/dist/composer-marks.js', 'embeddedComposerMarkFunctions'],
  ['frame/dist/composer-measure-embed.js', 'composerMeasuringPassScript'],
  ['frame/dist/composer-page-dom.js', 'embeddedInkFunctions'],
  ['frame/dist/composer-page-list.js', 'embeddedComposerPageListFunctions'],
  ['frame/dist/composer-page-references.js', 'composerPageReferenceScript'],
  ['frame/dist/composer-paragraph-measure.js', 'measuredTokensScript'],
  ['frame/dist/composer-paragraph.js', 'paragraphComposerScript'],
  ['frame/dist/composer-preflight.js', 'embeddedPreflightFunctions'],
  ['frame/dist/composer-progress.js', 'embeddedComposerProgressFunctions'],
  ['frame/dist/composer-properties-embed.js', 'embeddedComposerPropertyFunctions'],
  ['frame/dist/composer-source-staging.js', 'embeddedComposerStagingFunctions'],
  ['frame/dist/composer-table-header.js', 'embeddedComposerTableHeaderFunctions'],
  ['frame/dist/composer-tags.js', 'embeddedComposerTagFunctions'],
  ['frame/dist/composer-title-values.js', 'embeddedTitleValueFunctions'],
  ['frame/dist/composer-window-placement.js', 'embeddedComposerWindowPlacementFunctions'],
  ['frame/dist/composer-window-trim-boxes.js', 'embeddedComposerTrimBoxFunctions'],
  ['frame/dist/composer-window-trimming.js', 'embeddedComposerWindowTrimmingFunctions'],
  ['frame/dist/embedded-preflight.js', 'embeddedPreflightBounds'],
  ['frame/dist/keep-pass.js', 'keepPassScript'],
  ['frame/dist/slot-lines.js', 'embeddedSlotLineFunctions'],
  ['layout/dist/head-template.js', 'headTemplateScript'],
  ['layout/dist/hyphenate.js', 'hyphenationScript'],
  ['layout/dist/layout-script.js', 'layoutScript'],
  ['layout/dist/line-break.js', 'breakLinesScript'],
  ['layout/dist/line-numbers.js', 'numberLinesScript'],
  ['layout/dist/line-numbers.js', 'lineKeyedLabelsScript'],
  ['layout/dist/paginate-book.js', 'paginateScript'],
  ['layout/dist/plan-book.js', 'planBookScript'],
  ['layout/dist/plan-save.js', 'savedPlanScript'],
  ['layout/dist/side-notes.js', 'placeSideNotesScript'],
]

const layoutScripts = [{ name: 'guard', selects: 'guard', script: '' }]
const frameVariants = () =>
  ['refuse', 'sandboxed'].flatMap((scripts) =>
    [undefined, 'data-ready'].map((readyAfterAttribute) => ({
      nonce: 'guard',
      scripts,
      readyAfterAttribute,
      failureAttribute: 'data-failed',
      progressAttribute: 'data-progress',
      progressCallback: 'progress',
      readyCallback: 'ready',
      reportHeight: 'body',
      printAtMs: scripts === 'sandboxed' ? 0 : undefined,
      printBackground: true,
      bridgeForHost: true,
      documentToken: 'guard',
      reportLinks: true,
      preflight: 'print',
      layoutScripts,
    })),
  )

const WITH_ARGUMENTS = [
  ['frame/dist/book-presentation.js', 'bookPresentationScript', () => [['pages', '', 'config.pageMarker']]],
  ['frame/dist/bridge-link-follow.js', 'linkFollowBridgeScript', () => [[{ reportLinks: true }]]],
  [
    'frame/dist/bridge-post.js',
    'postBridgeScript',
    () => [
      [undefined, true],
      ['guard', true],
    ],
  ],
  ['frame/dist/bridge-slot-fit.js', 'slotFitBridgeScript', () => [['guard']]],
  ['frame/dist/bridge.js', 'buildFrameDocument', () => frameVariants().map((options) => ['<p></p>', options])],
  ['frame/dist/composer-dress.js', 'embeddedDressPlanPagesFunctions', () => [['progressMacrotask']]],
  ['frame/dist/composer-line-labels-embed.js', 'composerLineLabelConvergenceScript', () => [[false], [true]]],
  ['frame/dist/composer-measure-embed.js', 'embeddedComposerMeasureFunctions', () => [[false], [true]]],
  ['frame/dist/composer-replay.js', 'composerReplayScript', () => [[false], [true]]],
  ['frame/dist/composer-window-placement-script.js', 'composerWindowPlacementScript', () => [['boundary', 1, 1, 0]]],
  ['frame/dist/composer.js', 'embeddedComposerFunctions', () => [[false], [true]]],
  [
    'frame/dist/composer.js',
    'composerScript',
    () => [['{}'], ['{"lineNoteSeries":[{}]}'], ['{"presentation":{"spread":true,"reportPlace":true}}']],
  ],
  ['frame/dist/embedded-preflight.js', 'embeddedSurfacePreflight', () => [['print', 'data-preflight', 'preflight']]],
  ['frame/dist/font-load.js', 'declaredFontLoadExpression', () => [['declarations']]],
  ['frame/dist/layout-runtime.js', 'layoutRuntimeScript', () => [[layoutScripts]]],
  ['frame/dist/layout-runtime.js', 'layoutReadyBridgeScript', () => [[{ layoutScripts }]]],
  ['render/dist/overflow-measure.js', 'overflowMeasurementScript', () => [[400]]],
]

export const GENERATORS = [...PLAIN.map(([file, name]) => [file, name, () => [[]]]), ...WITH_ARGUMENTS]

// Returns every generated text, labelled by the call that made it.
export async function generatePageScripts(root) {
  const generated = []
  for (const [file, name, calls] of GENERATORS) {
    const module = await import(pathToFileURL(path.join(root, 'packages', file)).href)
    if (typeof module[name] !== 'function')
      throw new Error(`${file} no longer exports ${name}; update scripts/page-functions/generators.mjs.`)
    for (const [index, args] of calls().entries()) {
      const result = module[name](...args)
      generated.push({ label: `${name} #${index}`, name, result })
    }
  }
  return generated
}
