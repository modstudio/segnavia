import {
  AS_OF_CONTEXT,
  type AsOfDay,
  type BrandLogo,
  chooseMotifVersion,
  type FontReference,
  HEAD_TEMPLATE_MOTIF,
  LIBRARY_MOTIF_PREFIX,
  LOGO_MOTIF,
  LOGO_VERSION_ATTRIBUTE,
  MOTIF_ATTRIBUTE,
  type Motif,
  type MotifPlacement,
  type MotifSource,
  motifFieldAttribute,
  RECORD_CONTEXT,
  Refusal,
  resolveDirection,
  type Scripts,
} from '@segnavia/format'
import { type ChildNode, type Document, type Element, isTag } from 'domhandler'
import { bindingNames, bindingRoot, fill, hasBindings } from './bindings.ts'
import { applyMotifVersionLanguage, motifPlacementLanguage } from './motif-version-language.ts'
import { elements, parse, sanitize, serialize } from './sanitize.ts'

export const MOTIF_DEPTH_LIMIT = 8
export const MOTIF_PLACEMENT_LIMIT = 256

export interface ExpandMotifsOptions {
  source: MotifSource
  pins?: Record<string, string>
  // Empty values default to the document's non-empty <html lang> for expansion and refusal checks.
  lang?: string
  scripts: Scripts
  prefix: string
  linkOrigins?: Iterable<string>
  dataFonts?: boolean
  signal: AbortSignal
  day?: AsOfDay
  deferPaths?: Iterable<string>
  deferLibrary?: boolean
  logo?: BrandLogo
  logoBrand?: string
}

export interface PlacedMotif extends MotifPlacement {
  version: number
}

export interface ExpandedMotifs {
  html: string
  placed: PlacedMotif[]
  fonts: FontReference[]
  unavailable: string[]
}

export class MotifRefusedError extends Refusal {
  constructor(message: string) {
    super('motif', message)
    this.name = 'MotifRefusedError'
  }
}

interface ExpansionState {
  options: ExpandMotifsOptions
  validateOnly: boolean
  refusals: string[]
  placed: PlacedMotif[]
  fonts: Map<string, FontReference>
  unavailable: Set<string>
  motifCache: Map<string, Promise<Motif | undefined>>
  placements: number
}

function placementName(element: Element): string {
  const attributes = Object.entries(element.attribs)
    .filter(([name]) => name === MOTIF_ATTRIBUTE || name.startsWith(`${MOTIF_ATTRIBUTE}-`))
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([name, value]) => `${name}=${JSON.stringify(value)}`)
    .join(', ')
  return `motif placement ${attributes || `${MOTIF_ATTRIBUTE}=""`}`
}

function refusal(element: Element, problem: string, remedy: string): string {
  return `${placementName(element)} could not establish ${problem}; ${remedy} to clear this refusal.`
}

function motifElements(html: string): Element[] {
  return elements(parse(html).children).filter((element) => Object.hasOwn(element.attribs, MOTIF_ATTRIBUTE))
}

export function libraryMotifPlacementRefusal(html: string, allowHeadTemplate = false): string | undefined {
  const placed = motifElements(html).find((element) => {
    const key = element.attribs[MOTIF_ATTRIBUTE] ?? ''
    return key.startsWith(LIBRARY_MOTIF_PREFIX) && key !== LOGO_MOTIF && (!allowHeadTemplate || key !== HEAD_TEMPLATE_MOTIF)
  })
  if (!placed) return undefined
  if (placed.attribs[MOTIF_ATTRIBUTE] === HEAD_TEMPLATE_MOTIF) {
    return refusal(
      placed,
      'a head-template placement outside parent head, foot or region HTML',
      'move it into a parent head, foot or region',
    )
  }
  return refusal(placed, `a host motif key because "${LIBRARY_MOTIF_PREFIX}" is reserved for library motifs`, 'rename the motif key')
}

export function hasMotifPlacement(html: string): boolean {
  return motifElements(html).length > 0
}

export function hasHostMotifPlacement(html: string): boolean {
  return motifElements(html).some((element) => {
    const key = element.attribs[MOTIF_ATTRIBUTE] ?? ''
    return key !== HEAD_TEMPLATE_MOTIF && !key.startsWith(LIBRARY_MOTIF_PREFIX)
  })
}

export function renderMotifPlacements(html: string, replacement: (key: string) => string | undefined): string {
  const document = parse(html)
  const visit = (nodes: ChildNode[]): void => {
    for (const node of [...nodes]) {
      if (!isTag(node)) continue
      if (Object.hasOwn(node.attribs, MOTIF_ATTRIBUTE)) {
        const rendered = replacement(node.attribs[MOTIF_ATTRIBUTE] ?? '')
        if (rendered === undefined) {
          const index = nodes.indexOf(node)
          if (index >= 0) nodes.splice(index, 1)
          continue
        }
        delete node.attribs[MOTIF_ATTRIBUTE]
        replaceChildren(node, rendered)
      }
      visit(node.children)
    }
  }
  visit(document.children)
  return serialize(document)
}

function refuse(state: ExpansionState, element: Element, problem: string, remedy: string): false {
  const message = refusal(element, problem, remedy)
  if (!state.validateOnly) throw new MotifRefusedError(message)
  state.refusals.push(message)
  return false
}

function placementValues(
  element: Element,
  motif: Motif,
  inheritedLang: string | undefined,
  state: ExpansionState,
): Record<string, string> | undefined {
  const known = new Set(motif.fields.map((field) => motifFieldAttribute(field.key).toLowerCase()))
  known.add(motifFieldAttribute('lang').toLowerCase())
  const unknown = Object.keys(element.attribs).filter((name) => name.startsWith(`${MOTIF_ATTRIBUTE}-`) && !known.has(name))
  if (unknown.length > 0) {
    refuse(state, element, `fields for ${unknown.join(', ')}`, 'remove the unknown field attributes')
    return undefined
  }

  const values: Record<string, string> = {}
  for (const field of motif.fields) {
    const value = element.attribs[motifFieldAttribute(field.key).toLowerCase()] ?? field.default
    if (value === undefined) {
      if (field.required) {
        refuse(state, element, `a value for required field "${field.key}"`, `set ${motifFieldAttribute(field.key)}`)
        return undefined
      }
      continue
    }
    if (field.choices && !field.choices.includes(value)) {
      refuse(
        state,
        element,
        `an allowed value for field "${field.key}"`,
        `set ${motifFieldAttribute(field.key)} to one of ${field.choices.join(', ')}`,
      )
      return undefined
    }
    values[field.key] = value
  }
  const lang = motifPlacementLanguage(element.attribs[motifFieldAttribute('lang')], inheritedLang)
  if (lang !== undefined) values.lang = lang
  return values
}

function replaceChildren(element: Element, html: string): void {
  const children = parse(html).children
  for (const child of children) child.parent = element
  element.children = children
}

function expandLogoElement(
  element: Element,
  logo: BrandLogo | undefined,
  logoBrand = "the document's brand",
  state?: ExpansionState,
): void {
  const versionName = element.attribs[LOGO_VERSION_ATTRIBUTE]
  if (!logo) {
    const problem = `the logo of ${logoBrand}`
    const remedy = `add a logo to ${logoBrand} or remove the placement`
    if (state) {
      refuse(state, element, problem, remedy)
      return
    }
    throw new MotifRefusedError(refusal(element, problem, remedy))
  }
  const versions = logo.versions ?? {}
  const version = versionName !== undefined && Object.hasOwn(versions, versionName) ? versions[versionName] : undefined
  if (versionName !== undefined && version === undefined) {
    const problem = `logo version ${JSON.stringify(versionName)} of ${logoBrand}`
    const remedy = `add that version to the logo of ${logoBrand} or remove the placement`
    if (state) {
      refuse(state, element, problem, remedy)
      return
    }
    throw new MotifRefusedError(refusal(element, problem, remedy))
  }
  const selected = version ?? logo
  const inheritsText = version !== undefined && version.alt === undefined
  const alt = version?.alt ?? logo.alt
  const lang = version === undefined || inheritsText ? logo.lang : version.lang
  const dir = version === undefined || inheritsText ? logo.dir : version.dir
  const attributes = {
    src: selected.src,
    alt,
    ...(lang === undefined ? {} : { lang }),
    dir: dir ?? resolveDirection(undefined, lang, alt),
  }
  const image = parse('<img>').children.find(isTag)
  if (!image) throw new Error('The library logo motif could not create its image element.')
  image.attribs = attributes
  image.parent = element
  element.children = [image]
}

export function expandLogoMotifs(html: string, logo: BrandLogo | undefined, logoBrand?: string): string {
  if (!html.includes(LOGO_MOTIF)) return html
  const document = parse(html)
  const placements = elements(document.children).filter((element) => element.attribs[MOTIF_ATTRIBUTE] === LOGO_MOTIF)
  if (placements.length === 0) return html
  for (const element of placements) expandLogoElement(element, logo, logoBrand)
  return serialize(document)
}

function needsHostData(html: string, options: ExpandMotifsOptions): boolean {
  const deferred = new Set(options.deferPaths ?? [])
  const names = new Set(Object.values(bindingNames(options.prefix)))
  return elements(parse(html).children).some((held) =>
    Object.entries(held.attribs).some(([name, path]) => names.has(name) && !deferred.has(bindingRoot(path))),
  )
}

async function fillVersion(html: string, placement: MotifPlacement, element: Element, state: ExpansionState): Promise<string | undefined> {
  const data = await state.options.source.data?.(placement, { signal: state.options.signal, day: state.options.day })
  state.options.signal.throwIfAborted()
  if (data) {
    const deferred = new Set(state.options.deferPaths ?? [])
    for (const context of [RECORD_CONTEXT, AS_OF_CONTEXT]) {
      if (!deferred.has(context) || !Object.hasOwn(data, context)) continue
      refuse(
        state,
        element,
        `the reserved ${context} context because host data contains that key`,
        `remove ${context} from MotifSource.data`,
      )
      return undefined
    }
  }
  const filled = fill(html, {
    prefix: state.options.prefix,
    data: data ?? {},
    linkOrigins: state.options.linkOrigins,
    dataFonts: state.options.dataFonts,
    registerHrefOrigins: true,
    deferPaths: state.options.deferPaths,
  })
  for (const path of filled.unavailable) state.unavailable.add(path)
  return filled.html
}

async function motifFor(element: Element, state: ExpansionState): Promise<Motif | undefined> {
  const key = element.attribs[MOTIF_ATTRIBUTE] ?? ''
  if (!key) {
    refuse(state, element, 'a motif key', `set ${MOTIF_ATTRIBUTE} to a known motif key`)
    return undefined
  }
  if (key.startsWith(LIBRARY_MOTIF_PREFIX)) {
    refuse(state, element, `a host motif key because "${LIBRARY_MOTIF_PREFIX}" is reserved for library motifs`, 'rename the motif key')
    return undefined
  }
  const revision = state.options.pins && Object.hasOwn(state.options.pins, key) ? state.options.pins[key] : undefined
  const cacheKey = JSON.stringify([key, revision])
  let request = state.motifCache.get(cacheKey)
  if (!request) {
    request = state.options.source.motif(key, { ...(revision === undefined ? {} : { revision }), signal: state.options.signal })
    state.motifCache.set(cacheKey, request)
  }
  const motif = await request
  state.options.signal.throwIfAborted()
  if (!motif) {
    refuse(state, element, `motif "${key}"${revision ? ` at revision "${revision}"` : ''}`, 'make that motif available from the source')
    return undefined
  }
  if (motif.key.startsWith(LIBRARY_MOTIF_PREFIX)) {
    refuse(
      state,
      element,
      `a host MotifSource result key because "${LIBRARY_MOTIF_PREFIX}" is reserved for library motifs`,
      'rename the motif key',
    )
    return undefined
  }
  return motif
}

async function expandPlacement(element: Element, inheritedLang: string | undefined, stack: string[], state: ExpansionState): Promise<void> {
  state.options.signal.throwIfAborted()
  state.placements += 1
  if (state.placements > MOTIF_PLACEMENT_LIMIT) {
    refuse(state, element, `at most ${MOTIF_PLACEMENT_LIMIT} expanded motif placements`, 'reduce the number of motif placements')
    return
  }
  if (element.attribs[MOTIF_ATTRIBUTE] === LOGO_MOTIF) {
    expandLogoElement(element, state.options.logo, state.options.logoBrand, state)
    return
  }
  const motif = await motifFor(element, state)
  if (!motif) return
  if (stack.includes(motif.key)) {
    refuse(
      state,
      element,
      `an acyclic motif path because "${motif.key}" occurs in ${[...stack, motif.key].join(' -> ')}`,
      'remove the motif cycle',
    )
    return
  }
  if (stack.length >= MOTIF_DEPTH_LIMIT) {
    refuse(state, element, `a nesting depth within ${MOTIF_DEPTH_LIMIT}`, 'reduce the motif nesting depth')
    return
  }

  const values = placementValues(element, motif, inheritedLang, state)
  if (!values) return
  const choice = chooseMotifVersion(motif, values)
  if (!choice.ok) {
    refuse(state, element, `a unique matching version: ${choice.reason}`, 'add or revise a matching motif version or its placement values')
    return
  }
  const bound = hasBindings(choice.version.html, state.options.prefix)
  if (bound && state.options.scripts !== 'refuse') {
    refuse(state, element, 'a data-free motif version for a scripted page', 'remove its bindings or refuse page scripts')
    return
  }
  if (needsHostData(choice.version.html, state.options) && !state.options.source.data) {
    refuse(state, element, 'data for the motif version bindings', 'provide MotifSource.data or remove the bindings')
    return
  }

  const lang = choice.lang
  const fields = Object.fromEntries(Object.entries(values).filter(([key]) => key !== 'lang'))
  const placement = { key: motif.key, revision: motif.revision, lang, fields }
  let versionHtml = sanitize(choice.version.html, { linkOrigins: state.options.linkOrigins, dataFonts: state.options.dataFonts })
  if (bound && !state.validateOnly) {
    const filled = await fillVersion(versionHtml, placement, element, state)
    if (filled === undefined) return
    versionHtml = filled
  }

  const childLang = applyMotifVersionLanguage(element, choice, [values.lang, inheritedLang], versionHtml)
  replaceChildren(element, versionHtml)
  if (!state.validateOnly) {
    state.placed.push({ ...placement, version: choice.index })
    for (const font of motif.fonts) state.fonts.set(JSON.stringify(font), font)
  }
  await expandNodes(element.children, childLang, [...stack, motif.key], state)
}

async function expandNodes(nodes: ChildNode[], inheritedLang: string | undefined, stack: string[], state: ExpansionState): Promise<void> {
  for (const node of [...nodes]) {
    state.options.signal.throwIfAborted()
    if (!isTag(node)) continue
    if (
      Object.hasOwn(node.attribs, MOTIF_ATTRIBUTE) &&
      node.attribs[MOTIF_ATTRIBUTE] !== HEAD_TEMPLATE_MOTIF &&
      !(
        state.options.deferLibrary &&
        node.attribs[MOTIF_ATTRIBUTE] !== LOGO_MOTIF &&
        (node.attribs[MOTIF_ATTRIBUTE] ?? '').startsWith(LIBRARY_MOTIF_PREFIX)
      )
    )
      await expandPlacement(node, inheritedLang, stack, state)
    else await expandNodes(node.children, inheritedLang, stack, state)
  }
}

export function documentLanguage(html: string): string | undefined {
  const lang = elements(parse(html).children)
    .find((element) => element.name === 'html')
    ?.attribs.lang?.trim()
  return lang || undefined
}

async function run(
  html: string,
  options: ExpandMotifsOptions,
  validateOnly: boolean,
): Promise<{ document: Document; state: ExpansionState }> {
  const document = parse(html)
  const state: ExpansionState = {
    options,
    validateOnly,
    refusals: [],
    placed: [],
    fonts: new Map(),
    unavailable: new Set(),
    motifCache: new Map(),
    placements: 0,
  }
  const lang = options.lang?.trim() || documentLanguage(html)
  await expandNodes(document.children, lang, [], state)
  return { document, state }
}

export async function expandMotifs(html: string, options: ExpandMotifsOptions): Promise<ExpandedMotifs> {
  const { document, state } = await run(html, options, false)
  return { html: serialize(document), placed: state.placed, fonts: [...state.fonts.values()], unavailable: [...state.unavailable] }
}

export async function motifPlacementRefusals(html: string, options: ExpandMotifsOptions): Promise<string[]> {
  return (await run(html, options, true)).state.refusals
}
