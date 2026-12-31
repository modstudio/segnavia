import { embedFunction } from '@segnavia/html'
import {
  blockContainerDisplay,
  directlyHoldsInlineContent,
  insidePositionedBox,
  measureBlockConstraints,
  measuredBlockContainers,
} from './composer-block-containers.ts'
import { backgroundPaints, decorationEdges, parseBoxShadows, shadowParts } from './composer-decoration.ts'
import { attachBox, boxHeight, joiningCandidates, typicalBoxHeight } from './composer-line-boxes.ts'
import { measureLineNoteAnchors } from './composer-line-label-measure.ts'
import { insideSideNote } from './composer-line-range.ts'
import { embeddedComposerMarkFunctions } from './composer-marks.ts'
import {
  applyBoxDecorations,
  childLineBoxes,
  composerLayoutReady,
  decorationBoxTop,
  descendantKeepSignals,
  forcedPageBreak,
  groupedLineBoxes,
  inlineLevelDisplay,
  keepSignals,
  lineNumberedLines,
  linesWithChildContentBox,
  lineWithinBox,
  measuredBlockConstraints,
  measuredCandidateKeeps,
  measuredCandidateRun,
  measuredDecorationBoxes,
  measuredKeepRuns,
  measureLineBoxes,
  measurementRefusal,
  outermostKeepValue,
  recursiveLineBoxChild,
  sizeFlowGalley,
  skippableDescendantBoxDisplay,
} from './composer-measure.ts'
import { embeddedComposerPageListFunctions } from './composer-page-list.ts'
import { inlineSideNoteAnchorTop, measureSideNotes, sideNoteAnchorTop, sideNoteKind } from './composer-side-note-measure.ts'
import {
  cellReplacedBoxes,
  cellTextBoxes,
  descendantTables,
  headerTablesFor,
  linesWithDescendantTables,
  linesWithTableHeaderHeights,
  measureTableLines,
  measureTableRow,
  repeatedTableHeaderHeight,
  repeatedTableHeaderIndexes,
  stackedTableHeaders,
  tableRenderedInFlow,
  tableRowLines,
} from './composer-table-measure.ts'

function embeddedComposerCoreMeasurementFunctions(): string[] {
  return [
    embedFunction('measureLineBoxes', measureLineBoxes),
    embedFunction('measurementRefusal', measurementRefusal),
    embeddedComposerMarkFunctions(),
    embeddedComposerPageListFunctions(),
  ]
}

function embeddedBlockContainerFunctions(): string[] {
  return [
    embedFunction('blockContainerDisplay', blockContainerDisplay),
    embedFunction('directlyHoldsInlineContent', directlyHoldsInlineContent),
    embedFunction('insidePositionedBox', insidePositionedBox),
    embedFunction('measuredBlockContainers', measuredBlockContainers),
    embedFunction('measureBlockConstraints', measureBlockConstraints),
  ]
}

function embeddedLineBoxFunctions(): string[] {
  return [
    embedFunction('boxHeight', boxHeight),
    embedFunction('typicalBoxHeight', typicalBoxHeight),
    embedFunction('joiningCandidates', joiningCandidates),
    embedFunction('attachBox', attachBox),
    embedFunction('groupedLineBoxes', groupedLineBoxes),
  ]
}

function lineIndex(top: number, lines: readonly { top: number; bottom: number }[]): number {
  let index = 0
  for (const [current, line] of lines.entries()) {
    if (top >= line.top - 0.5 && top < line.bottom + 0.5) return current
    if (line.top <= top) index = current
  }
  return index
}

function blockKind(tag: string): string {
  if (/^h[1-6]$/.test(tag)) return 'heading'
  if (tag === 'table') return 'table'
  if (tag === 'figure' || tag === 'img') return 'figure'
  return 'text'
}

function chapterOf(element: Element): number {
  return Number(element.getAttribute('data-segnavia-chapter') ?? 0)
}

// One Range serves the whole measuring pass. Every use selects its own boundaries
// immediately before reading and never reads across a nested measurement.
// A provider-supplied Range is never passed in.
export function composerMeasuringPassScript(): string {
  return `${embedFunction('lineIndex', lineIndex)}
${embedFunction('blockKind', blockKind)}
${embedFunction('chapterOf', chapterOf)}
var measuringRange=document.createRange();
var blockLines=function(element,origin){return measureLineBoxes(element,origin,measuringRange);};`
}

export function embeddedComposerMeasureFunctions(lineNotes = false): string {
  return [
    embedFunction('keepSignals', keepSignals),
    embedFunction('outermostKeepValue', outermostKeepValue),
    embedFunction('descendantKeepSignals', descendantKeepSignals),
    embedFunction('decorationBoxTop', decorationBoxTop),
    embedFunction('inlineLevelDisplay', inlineLevelDisplay),
    embedFunction('skippableDescendantBoxDisplay', skippableDescendantBoxDisplay),
    embedFunction('measuredBlockConstraints', measuredBlockConstraints),
    embedFunction('lineWithinBox', lineWithinBox),
    embedFunction('measuredCandidateRun', measuredCandidateRun),
    ...embeddedBlockContainerFunctions(),
    embedFunction('measuredCandidateKeeps', measuredCandidateKeeps),
    embedFunction('measuredKeepRuns', measuredKeepRuns),
    embedFunction('backgroundPaints', backgroundPaints),
    embedFunction('shadowParts', shadowParts),
    embedFunction('parseBoxShadows', parseBoxShadows),
    embedFunction('measuredDecorationBoxes', measuredDecorationBoxes),
    embedFunction('decorationEdges', decorationEdges),
    embedFunction('applyBoxDecorations', applyBoxDecorations),
    embedFunction('forcedPageBreak', forcedPageBreak),
    embedFunction('composerLayoutReady', composerLayoutReady),
    embedFunction('insideSideNote', insideSideNote),
    embedFunction('recursiveLineBoxChild', recursiveLineBoxChild),
    embedFunction('linesWithChildContentBox', linesWithChildContentBox),
    embedFunction('childLineBoxes', childLineBoxes),
    ...embeddedLineBoxFunctions(),
    embedFunction('sizeFlowGalley', sizeFlowGalley),
    embedFunction('tableRowLines', tableRowLines),
    embedFunction('linesWithDescendantTables', linesWithDescendantTables),
    embedFunction('cellTextBoxes', cellTextBoxes),
    embedFunction('cellReplacedBoxes', cellReplacedBoxes),
    embedFunction('descendantTables', descendantTables),
    embedFunction('measureTableRow', measureTableRow),
    embedFunction('lineNumberedLines', lineNumberedLines),
    embedFunction('inlineSideNoteAnchorTop', inlineSideNoteAnchorTop),
    embedFunction('sideNoteAnchorTop', sideNoteAnchorTop),
    embedFunction('sideNoteKind', sideNoteKind),
    embedFunction('measureSideNotes', measureSideNotes),
    ...(lineNotes ? [embedFunction('measureLineNoteAnchors', measureLineNoteAnchors)] : []),
    embedFunction('measureTableLines', measureTableLines),
    embedFunction('tableRenderedInFlow', tableRenderedInFlow),
    embedFunction('repeatedTableHeaderIndexes', repeatedTableHeaderIndexes),
    embedFunction('stackedTableHeaders', stackedTableHeaders),
    embedFunction('repeatedTableHeaderHeight', repeatedTableHeaderHeight),
    embedFunction('linesWithTableHeaderHeights', linesWithTableHeaderHeights),
    embedFunction('headerTablesFor', headerTablesFor),
    ...embeddedComposerCoreMeasurementFunctions(),
  ].join('\n')
}
