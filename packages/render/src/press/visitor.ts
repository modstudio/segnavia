import { PDFArray, PDFDict, type PDFDocument, PDFName, type PDFObject, type PDFRawStream, PDFRef } from 'pdf-lib'
import { dictionaryOf, nameOf, numberOf, rawStreamOf } from './pdf-objects.ts'
import { type FunctionDecision, shadingFunctionAction } from './policy.ts'

export interface PressGraphActions {
  beginContentsSequence?: () => void
  content: (
    object: PDFObject,
    stream: PDFRawStream,
    replace: (stream: PDFRawStream) => void,
    resources: PDFDict | undefined,
    mask: MaskContext,
  ) => void
  // Every use, including a stream already seen, so each owner's resources can be checked before a rewrite.
  contentContext?: (stream: PDFRawStream, resources: PDFDict | undefined) => void
  endContentsSequence?: () => void
  function: (fn: PDFDict | undefined, decision: FunctionDecision, mask: MaskContext) => void
  group: (owner: PDFDict, stream: PDFRawStream | undefined, mask: MaskContext) => void
  image: (stream: PDFRawStream, mask: MaskContext, replace: (object: PDFObject) => void) => void
  // When set, each page Contents stream is fed every time it appears; the convert pass leaves this unset so streams stay unique.
  replayPageContents?: boolean
  shading: (shading: PDFDict, pattern: PDFDict | undefined, mask: MaskContext) => boolean
  softMask?: (graphicsState: PDFDict, mask: PDFDict, source: PDFRawStream, resources: PDFDict | undefined) => void
}

export type MaskContext = 'none' | 'luminosity' | 'alpha'

interface WalkState {
  actions?: PressGraphActions
  document: PDFDocument
  functions: WeakSet<PDFDict>
  maskSources: WeakMap<PDFRawStream, Exclude<MaskContext, 'none'>>
  resources: WeakSet<PDFDict>
  references: Set<string>
  streams: WeakSet<PDFRawStream>
}

const key = (name: string): PDFName => PDFName.of(name)
const resolved = (state: WalkState, object: PDFObject | undefined): PDFObject | undefined =>
  object instanceof PDFRef ? state.document.context.lookup(object) : object
const dictionary = (state: WalkState, object: PDFObject | undefined): PDFDict | undefined => dictionaryOf(resolved(state, object))
const stream = (state: WalkState, object: PDFObject | undefined): PDFRawStream | undefined => rawStreamOf(resolved(state, object))

function rememberRef(state: WalkState, object: PDFObject): boolean {
  if (!(object instanceof PDFRef)) return false
  const label = object.toString()
  if (state.references.has(label)) return true
  state.references.add(label)
  return false
}

function visitContent(
  state: WalkState,
  object: PDFObject | undefined,
  replace: (value: PDFRawStream) => void,
  enclosing?: PDFDict,
  replay = false,
  nestResources = true,
  context: MaskContext = 'none',
): void {
  if (!object) return
  const seenRef = rememberRef(state, object)
  const found = stream(state, object)
  if (!found) return
  const seenStream = state.streams.has(found)
  if (!seenStream) state.streams.add(found)
  const seen = seenRef || seenStream
  const own = found.dict.lookupMaybe(key('Resources'), PDFDict)
  const resources = own ?? enclosing
  state.actions?.contentContext?.(found, resources)
  if (seen && !replay) return
  const mask = state.maskSources.get(found) ?? context
  if (!seen) state.actions?.group(found.dict, found, mask)
  state.actions?.content(object, found, replace, resources, mask)
  if (nestResources && !seen) visitResources(state, own, mask)
}

function visitSoftMask(state: WalkState, object: PDFObject | undefined, enclosing?: PDFDict): void {
  const graphicsState = dictionary(state, object)
  const mask = dictionary(state, graphicsState?.get(key('SMask')))
  const sourceObject = mask?.get(key('G'))
  const source = stream(state, sourceObject)
  if (!graphicsState || !mask || !source || !sourceObject) return
  state.actions?.softMask?.(graphicsState, mask, source, source.dict.lookupMaybe(key('Resources'), PDFDict) ?? enclosing)
  const context = nameOf(mask.get(key('S'))) === 'Alpha' ? 'alpha' : 'luminosity'
  state.maskSources.set(source, context)
  visitContent(state, sourceObject, (replacement) => mask?.set(key('G'), replacement), enclosing, false, true, context)
}

function visitAppearances(state: WalkState, page: PDFDict, enclosing?: PDFDict): void {
  const annotations = resolved(state, page.get(key('Annots')))
  if (!(annotations instanceof PDFArray)) return
  for (let index = 0; index < annotations.size(); index++) {
    const appearance = dictionary(state, dictionary(state, annotations.get(index))?.get(key('AP')))
    for (const name of ['N', 'R', 'D']) {
      const object = appearance?.get(key(name))
      if (!object) continue
      if (stream(state, object)) visitContent(state, object, (replacement) => appearance?.set(key(name), replacement), enclosing)
      else {
        const states = dictionary(state, object)
        for (const [stateName, stateObject] of states?.entries() ?? [])
          visitContent(state, stateObject, (replacement) => states?.set(stateName, replacement), enclosing)
      }
    }
  }
}

function visitFunction(state: WalkState, object: PDFObject | undefined, context: MaskContext): void {
  const fn = dictionary(state, object)
  if (fn && state.functions.has(fn)) return
  if (fn) state.functions.add(fn)
  const type = fn ? numberOf(fn, 'FunctionType') : undefined
  const functions = type === 3 ? fn?.lookupMaybe(key('Functions'), PDFArray) : undefined
  const decision = shadingFunctionAction(type, Boolean(fn), type !== 3 || Boolean(functions))
  state.actions?.function(fn, decision, context)
  for (let index = 0; index < (functions?.size() ?? 0); index++) visitFunction(state, functions?.get(index), context)
}

function visitShading(state: WalkState, shading: PDFDict, pattern: PDFDict | undefined, context: MaskContext): void {
  if (state.actions?.shading(shading, pattern, context)) visitFunction(state, shading.get(key('Function')), context)
}

function visitShadings(state: WalkState, resources: PDFDict, context: MaskContext): void {
  const shadings = resources.lookupMaybe(key('Shading'), PDFDict)
  for (const [, object] of shadings?.entries() ?? []) {
    const found = dictionary(state, object)
    if (found) visitShading(state, found, undefined, context)
  }
}

function visitPatterns(state: WalkState, resources: PDFDict, context: MaskContext): void {
  const patterns = resources.lookupMaybe(key('Pattern'), PDFDict)
  for (const [name, object] of patterns?.entries() ?? []) {
    const found = dictionary(state, object)
    if (!found) continue
    if (numberOf(found, 'PatternType') === 2) {
      const shading = dictionary(state, found.get(key('Shading')))
      if (shading) visitShading(state, shading, found, context)
    } else
      visitContent(
        state,
        object,
        (replacement) => patterns?.set(name, replacement),
        found.lookupMaybe(key('Resources'), PDFDict) ?? resources,
        false,
        true,
        context,
      )
    visitResources(state, found.lookupMaybe(key('Resources'), PDFDict), context)
  }
}

function visitGraphicsStates(state: WalkState, resources: PDFDict): void {
  const graphicsStates = resources.lookupMaybe(key('ExtGState'), PDFDict)
  for (const [, object] of graphicsStates?.entries() ?? []) visitSoftMask(state, object, resources)
}

function visitXObjects(state: WalkState, resources: PDFDict, context: MaskContext): void {
  const xObjects = resources.lookupMaybe(key('XObject'), PDFDict)
  for (const [name, object] of xObjects?.entries() ?? []) {
    const found = stream(state, object)
    if (!found) continue
    if (nameOf(found.dict.get(key('Subtype'))) === 'Image')
      state.actions?.image(found, context, (replacement) => xObjects?.set(name, replacement))
    else
      visitContent(
        state,
        object,
        (replacement) => xObjects?.set(name, replacement),
        found.dict.lookupMaybe(key('Resources'), PDFDict) ?? resources,
        false,
        true,
        context,
      )
  }
}

function visitFonts(state: WalkState, resources: PDFDict, context: MaskContext): void {
  const fonts = resources.lookupMaybe(key('Font'), PDFDict)
  for (const [, object] of fonts?.entries() ?? []) {
    const font = dictionary(state, object)
    if (!font || nameOf(font.get(key('Subtype'))) !== 'Type3') continue
    const charProcs = font.lookupMaybe(key('CharProcs'), PDFDict)
    for (const [name, glyph] of charProcs?.entries() ?? [])
      visitContent(
        state,
        glyph,
        (replacement) => charProcs?.set(name, replacement),
        font.lookupMaybe(key('Resources'), PDFDict) ?? resources,
        false,
        true,
        context,
      )
    visitResources(state, font.lookupMaybe(key('Resources'), PDFDict), context)
  }
}

function visitResources(state: WalkState, resources: PDFDict | undefined, context: MaskContext = 'none'): void {
  if (!resources || state.resources.has(resources)) return
  state.resources.add(resources)
  // XObjects and Type 3 glyphs are content streams; walk them with other content before listing shadings and patterns.
  visitGraphicsStates(state, resources)
  visitXObjects(state, resources, context)
  visitFonts(state, resources, context)
  visitShadings(state, resources, context)
  visitPatterns(state, resources, context)
}

function visitPageContents(state: WalkState, page: PDFDict, contents: PDFObject | undefined, pageResources: PDFDict | undefined): void {
  const replay = Boolean(state.actions?.replayPageContents)
  const nested: PDFDict[] = []
  const feed = (object: PDFObject | undefined, replace: (value: PDFRawStream) => void) => {
    visitContent(state, object, replace, pageResources, replay, false)
    const own = stream(state, object)?.dict.lookupMaybe(key('Resources'), PDFDict)
    if (own) nested.push(own)
  }
  if (contents instanceof PDFArray) {
    // A page Contents array is one graphics-state sequence (PDF 7.8.2). Nested resources are walked after it ends so they do not share that tracker.
    state.actions?.beginContentsSequence?.()
    for (let index = 0; index < contents.size(); index++) feed(contents.get(index), (replacement) => contents.set(index, replacement))
    state.actions?.endContentsSequence?.()
  } else feed(contents, (replacement) => page.set(key('Contents'), replacement))
  for (const resources of nested) visitResources(state, resources)
}

function traverse(
  document: PDFDocument,
  maskSources: WeakMap<PDFRawStream, Exclude<MaskContext, 'none'>>,
  actions?: PressGraphActions,
): void {
  const state: WalkState = {
    document,
    maskSources,
    actions,
    functions: new WeakSet(),
    references: new Set(),
    resources: new WeakSet(),
    streams: new WeakSet(),
  }
  for (const page of document.getPages()) {
    actions?.group(page.node, undefined, 'none')
    const pageResources = page.node.Resources()
    visitPageContents(state, page.node, page.node.Contents(), pageResources)
    visitResources(state, pageResources)
    visitAppearances(state, page.node, pageResources)
  }
}

export function walkPressGraph(document: PDFDocument, actions: PressGraphActions): void {
  const maskSources = new WeakMap<PDFRawStream, Exclude<MaskContext, 'none'>>()
  // The first traversal only records mask sources so the action traversal can distinguish their groups from ordinary transparency groups.
  traverse(document, maskSources)
  traverse(document, maskSources, actions)
}
