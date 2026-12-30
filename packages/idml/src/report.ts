export interface IdmlFontUse {
  appliedFont: string
  fontStyle?: string
  locations: string[]
}

export interface IdmlMixedMasterChapter {
  chapter: string
  side: 'recto' | 'verso'
  masters: string[]
  chosen: string
}

export interface IdmlLinkUse {
  uri: string
  locations: string[]
}

export type IdmlWorkaroundPattern =
  | 'emptyParagraph'
  | 'typedNumber'
  | 'speakerLabel'
  | 'refrain'
  | 'alignedPairs'
  | 'itemRow'
  | 'pageNumberFrame'
  | 'runningHeadFrame'

/** The item a workaround became, or `unmodeled` where it stays as the file has it. */
export type IdmlWorkaroundResult = 'spaceBefore' | 'orderedList' | 'folio' | 'headTemplate' | 'unmodeled'

export interface IdmlWorkaround {
  /** The hand-made construction that was recognized. */
  pattern: IdmlWorkaroundPattern
  locations: string[]
  became: IdmlWorkaroundResult
}

/** Why a section's numbering did not carry over as the file has it. */
export type IdmlSectionNumberingReason = 'style' | 'prefix' | 'restart' | 'insideChapter' | 'noChapterStart' | 'partOpener' | 'unknownPage'

export interface IdmlSectionNumberingIssue {
  section: string
  /** The page the section starts on. */
  page: string
  reason: IdmlSectionNumberingReason
}

export interface IdmlLayerReport {
  name: string
  visible: boolean
  printable: boolean
  /** The page items on the layer. */
  items: number
  /** The condition a hidden or non-printing layer became. */
  condition?: string
}

export interface IdmlReportData {
  unsupportedElements: Record<string, number>
  unsupportedStyleProperties: Record<string, number>
  unsupportedOverrideProperties: Record<string, number>
  unsupportedSpecialCharacters: Record<string, number>
  unsupportedLanguages: Record<string, number>
  spotColors: Record<string, number>
  locations: Record<string, string[]>
  fonts: IdmlFontUse[]
  unmappedFonts: IdmlFontUse[]
  links: IdmlLinkUse[]
  strippedAssetContent: Record<string, string[]>
  versoOpenings: Record<string, string[]>
  mixedMasterChapters: IdmlMixedMasterChapter[]
  unmappedFeatures: Record<string, string[]>
  /** Every text style name each IDML style name became, in file order. */
  styleNames: Record<string, string[]>
  styleInheritance: Record<string, string[]>
  workarounds: IdmlWorkaround[]
  sectionNumbering: IdmlSectionNumberingIssue[]
  layers: IdmlLayerReport[]
  /** Where each condition the file applies but does not define is applied. */
  unknownConditions: Record<string, string[]>
}

const BUCKET_NAMES = {
  unsupportedElements: 'element',
  unsupportedStyleProperties: 'style',
  unsupportedOverrideProperties: 'override',
  unsupportedSpecialCharacters: 'special',
  unsupportedLanguages: 'language',
  spotColors: 'spot',
} as const

type BucketKey = keyof typeof BUCKET_NAMES
const KEYED_RECORD_NAMES = ['unknownConditions', 'versoOpenings'] as const
type KeyedRecordName = (typeof KEYED_RECORD_NAMES)[number]

export function fontUseKey(appliedFont: string, fontStyle: string | undefined): string {
  return `${appliedFont}\u0000${fontStyle ?? ''}`
}

function sortedNames(values: Map<string, string[]>): Record<string, string[]> {
  const entries = [...values].sort(([a], [b]) => a.localeCompare(b))
  return Object.fromEntries(entries.map(([key, names]) => [key, [...names].sort((a, b) => a.localeCompare(b))]))
}

export class ReportCollector {
  readonly locations = new Map<string, string[]>()
  readonly fonts = new Map<string, IdmlFontUse>()
  readonly unmappedFonts = new Map<string, IdmlFontUse>()
  readonly links = new Map<string, IdmlLinkUse>()
  readonly strippedAssetContent = new Map<string, string[]>()
  readonly versoOpenings = new Map<string, string[]>()
  readonly unknownConditions = new Map<string, string[]>()
  readonly layers: IdmlLayerReport[] = []
  readonly mixedMasterChapters: IdmlMixedMasterChapter[]
  readonly sectionNumbering: IdmlSectionNumberingIssue[]
  readonly unmappedFeatures = new Map<string, string[]>()
  readonly styleNames = new Map<string, string[]>()
  readonly styleInheritance = new Map<string, string[]>()
  readonly workarounds = new Map<string, IdmlWorkaround>()
  private readonly buckets = Object.fromEntries(Object.keys(BUCKET_NAMES).map((name) => [name, new Map<string, number>()])) as Record<
    BucketKey,
    Map<string, number>
  >

  get unsupportedElements(): Map<string, number> {
    return this.buckets.unsupportedElements
  }
  get unsupportedStyleProperties(): Map<string, number> {
    return this.buckets.unsupportedStyleProperties
  }
  get unsupportedOverrideProperties(): Map<string, number> {
    return this.buckets.unsupportedOverrideProperties
  }
  get unsupportedSpecialCharacters(): Map<string, number> {
    return this.buckets.unsupportedSpecialCharacters
  }
  get unsupportedLanguages(): Map<string, number> {
    return this.buckets.unsupportedLanguages
  }
  get spotColors(): Map<string, number> {
    return this.buckets.spotColors
  }

  constructor(seed?: Partial<IdmlReportData>) {
    this.mixedMasterChapters = [...(seed?.mixedMasterChapters ?? [])]
    this.sectionNumbering = [...(seed?.sectionNumbering ?? [])]
    for (const name of Object.keys(BUCKET_NAMES) as BucketKey[]) {
      for (const [key, count] of Object.entries(seed?.[name] ?? {})) this.buckets[name].set(key, count)
    }
    for (const [key, locations] of Object.entries(seed?.locations ?? {})) this.locations.set(key, [...locations])
    for (const [feature, values] of Object.entries(seed?.unmappedFeatures ?? {})) {
      for (const value of values) this.unmappedFeature(feature, value)
    }
    for (const [name, textStyles] of Object.entries(seed?.styleNames ?? {})) {
      for (const textStyle of textStyles) this.styleName(name, textStyle)
    }
    for (const [fault, names] of Object.entries(seed?.styleInheritance ?? {})) {
      for (const name of names) this.styleFault(fault, name)
    }
    this.seedStrippedAssets(seed?.strippedAssetContent)
    this.seedKeyedRecords(seed)
  }

  private seedStrippedAssets(records: Record<string, string[]> = {}): void {
    for (const [uri, findings] of Object.entries(records)) {
      for (const finding of findings) this.strippedAsset(uri, finding)
    }
  }

  private seedKeyedRecords(seed?: Partial<IdmlReportData>): void {
    for (const font of seed?.fonts ?? []) this.font(font.appliedFont, font.fontStyle, font.locations[0] ?? 'Resources/Styles.xml')
    for (const font of seed?.unmappedFonts ?? []) {
      for (const location of font.locations) this.unmappedFont(font.appliedFont, font.fontStyle, location)
    }
    this.seedWorkarounds(seed?.workarounds ?? [])
    this.layers.push(...(seed?.layers ?? []))
    for (const link of seed?.links ?? []) for (const location of link.locations) this.link(link.uri, location)
    for (const name of KEYED_RECORD_NAMES) {
      for (const [key, locations] of Object.entries(seed?.[name] ?? {})) {
        for (const location of locations) this.recordKeyed(this[name], key, location)
      }
    }
  }

  private seedWorkarounds(workarounds: IdmlWorkaround[]): void {
    for (const { pattern, became, locations } of workarounds) {
      for (const location of locations) this.workaround(pattern, became, location)
    }
  }

  add(bucket: Map<string, number>, name: string, location: string, count = 1): void {
    bucket.set(name, (bucket.get(name) ?? 0) + count)
    const key = `${this.bucketName(bucket)}:${name}`
    const values = this.locations.get(key) ?? []
    if (values.length < 5 && !values.includes(location)) values.push(location)
    this.locations.set(key, values)
  }

  addOnce(bucket: Map<string, number>, name: string, location: string): void {
    const key = `${this.bucketName(bucket)}:${name}`
    if (this.locations.get(key)?.includes(location)) return
    this.add(bucket, name, location)
  }

  font(appliedFont: string | undefined, fontStyle: string | undefined, location: string): void {
    if (!appliedFont) return
    this.record(this.fonts, appliedFont, fontStyle, location)
  }

  unmappedFont(appliedFont: string, fontStyle: string | undefined, location: string): void {
    this.record(this.unmappedFonts, appliedFont, fontStyle, location)
  }

  link(uri: string, location: string): void {
    const found = this.links.get(uri) ?? { uri, locations: [] }
    this.recordLocation(found.locations, location)
    this.links.set(uri, found)
  }

  // Every entry is kept, because each names something the document no longer has.
  strippedAsset(uri: string, finding: string): void {
    this.recordName(this.strippedAssetContent, uri, finding)
  }

  unknownCondition(name: string, location: string): void {
    this.recordKeyed(this.unknownConditions, name, location)
  }

  versoOpening(story: string, page: string): void {
    this.recordKeyed(this.versoOpenings, story, page)
  }

  // Every location is kept, because each one is a place to check or rework.
  workaround(pattern: IdmlWorkaroundPattern, became: IdmlWorkaroundResult, location: string): void {
    const key = `${pattern}\u0000${became}`
    const found = this.workarounds.get(key) ?? { pattern, locations: [], became }
    if (!found.locations.includes(location)) found.locations.push(location)
    this.workarounds.set(key, found)
  }

  unmappedFeature(feature: string, value: string): void {
    this.recordName(this.unmappedFeatures, feature, value)
  }

  styleFault(fault: string, name: string): void {
    this.recordName(this.styleInheritance, fault, name)
  }

  // A paragraph and a character style may share a name, so each name holds a list.
  styleName(name: string, textStyle: string): void {
    this.recordName(this.styleNames, name, textStyle)
  }

  private recordName(target: Map<string, string[]>, key: string, name: string): void {
    const found = target.get(key) ?? []
    if (!found.includes(name)) found.push(name)
    target.set(key, found)
  }

  private recordKeyed(target: Map<string, string[]>, key: string, location: string): void {
    const found = target.get(key) ?? []
    this.recordLocation(found, location)
    target.set(key, found)
  }

  private record(target: Map<string, IdmlFontUse>, appliedFont: string, fontStyle: string | undefined, location: string): void {
    const key = fontUseKey(appliedFont, fontStyle)
    const found = target.get(key) ?? { appliedFont, ...(fontStyle ? { fontStyle } : {}), locations: [] }
    this.recordLocation(found.locations, location)
    target.set(key, found)
  }

  private recordLocation(target: string[], location: string): void {
    if (target.length < 5 && !target.includes(location)) target.push(location)
  }

  data(): IdmlReportData {
    const record = (values: Map<string, number>) => Object.fromEntries([...values].sort(([a], [b]) => a.localeCompare(b)))
    const buckets = Object.fromEntries(
      (Object.keys(BUCKET_NAMES) as BucketKey[]).map((name) => [name, record(this.buckets[name])]),
    ) as Pick<IdmlReportData, BucketKey>
    const keyedRecords = Object.fromEntries(
      KEYED_RECORD_NAMES.map((name) => [name, Object.fromEntries([...this[name]].sort(([a], [b]) => a.localeCompare(b)))]),
    ) as Pick<IdmlReportData, KeyedRecordName>
    return {
      ...buckets,
      ...keyedRecords,
      strippedAssetContent: Object.fromEntries([...this.strippedAssetContent].sort(([a], [b]) => a.localeCompare(b))),
      locations: Object.fromEntries([...this.locations].sort(([a], [b]) => a.localeCompare(b))),
      fonts: [...this.fonts.values()],
      unmappedFonts: [...this.unmappedFonts.values()],
      links: [...this.links.values()],
      mixedMasterChapters: [...this.mixedMasterChapters],
      sectionNumbering: [...this.sectionNumbering],
      layers: [...this.layers],
      unmappedFeatures: sortedNames(this.unmappedFeatures),
      styleNames: Object.fromEntries(
        [...this.styleNames].sort(([a], [b]) => a.localeCompare(b)).map(([name, styles]) => [name, [...styles]]),
      ),
      styleInheritance: sortedNames(this.styleInheritance),
      workarounds: [...this.workarounds]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, found]) => ({ ...found, locations: [...found.locations] })),
    }
  }

  private bucketName(bucket: Map<string, number>): string {
    const found = (Object.keys(BUCKET_NAMES) as BucketKey[]).find((name) => this.buckets[name] === bucket)
    if (!found) throw new Error('Report bucket is not registered.')
    return BUCKET_NAMES[found]
  }
}
