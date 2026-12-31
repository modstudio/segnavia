export type StylePropertyMapping =
  | { kind: 'css'; css: string }
  | { kind: 'direction' | 'language' | 'font' | 'columns' | 'composition' | 'non-formatting' }

const css = (name: string): StylePropertyMapping => ({ kind: 'css', css: name })
const nonFormatting: StylePropertyMapping = { kind: 'non-formatting' }

/** The physical sides and corners IDML names a paragraph box's settings by. */
export const BOX_SIDES = ['Top', 'Bottom', 'Left', 'Right'] as const
export const BOX_CORNERS = ['TopLeft', 'TopRight', 'BottomLeft', 'BottomRight'] as const

type BoxGroup = 'paragraph-shading' | 'paragraph-border'

// A box's own settings, then the offset of each side and the shape of each corner.
function boxEntries(group: BoxGroup, prefix: string, settings: readonly string[]): Record<string, StylePropertyMapping> {
  const names = [
    ...settings,
    ...BOX_SIDES.map((side) => `${side}Offset`),
    ...BOX_CORNERS.flatMap((corner) => [`${corner}CornerOption`, `${corner}CornerRadius`]),
  ]
  return Object.fromEntries(names.map((name) => [`${prefix}${name}`, css(group)]))
}

// This is the single census of IDML properties the story and CSS mappers consume.
export const STYLE_PROPERTY_MAPPINGS: Readonly<Record<string, StylePropertyMapping>> = {
  PointSize: css('font-size'),
  Leading: css('line-height'),
  AutoLeading: css('line-height'),
  Tracking: css('letter-spacing'),
  SpaceBefore: css('margin-block-start'),
  SpaceAfter: css('margin-block-end'),
  FirstLineIndent: css('text-indent'),
  Capitalization: css('capitalization'),
  Underline: css('text-decoration-line'),
  FillColor: css('color'),
  LeftIndent: css('padding-inline'),
  RightIndent: css('padding-inline'),
  Justification: css('text-align'),
  KeepWithNext: css('keeps'),
  KeepLinesTogether: css('keeps'),
  KeepAllLinesTogether: css('keeps'),
  KeepFirstLines: css('keeps'),
  KeepLastLines: css('keeps'),
  Composer: { kind: 'composition' },
  MinimumWordSpacing: { kind: 'composition' },
  DesiredWordSpacing: { kind: 'composition' },
  MaximumWordSpacing: { kind: 'composition' },
  Hyphenation: { kind: 'composition' },
  StartParagraph: css('starts'),
  ...boxEntries('paragraph-shading', 'ParagraphShading', [
    'On',
    'Color',
    'Tint',
    'Width',
    'TopOrigin',
    'BottomOrigin',
    'ClipToFrame',
    'SuppressPrinting',
  ]),
  ...boxEntries('paragraph-border', 'ParagraphBorder', [
    'On',
    'Color',
    'Tint',
    'Type',
    'Width',
    'TopOrigin',
    'BottomOrigin',
    ...BOX_SIDES.map((side) => `${side}LineWeight`),
  ]),
  ParagraphDirection: { kind: 'direction' },
  AppliedLanguage: { kind: 'language' },
  AppliedFont: { kind: 'font' },
  FontStyle: { kind: 'font' },
  SpanColumnType: { kind: 'columns' },
  Self: nonFormatting,
  Name: nonFormatting,
  BasedOn: nonFormatting,
  AppliedParagraphStyle: nonFormatting,
  AppliedCharacterStyle: nonFormatting,
  AppliedConditions: nonFormatting,
  EmitCss: nonFormatting,
  StyleUniqueId: nonFormatting,
  KeyboardShortcut: nonFormatting,
  ExtendedKeyboardShortcut: nonFormatting,
  Imported: nonFormatting,
  PreviewColor: nonFormatting,
  IncludeClass: nonFormatting,
  EpubAriaRole: nonFormatting,
  SplitDocument: nonFormatting,
  NextStyle: nonFormatting,
}

/** The census's names for one box's settings. */
export function boxProperties(group: BoxGroup): string[] {
  return Object.entries(STYLE_PROPERTY_MAPPINGS).flatMap(([name, mapping]) =>
    mapping.kind === 'css' && mapping.css === group ? [name] : [],
  )
}

export function stylePropertyMapping(name: string): StylePropertyMapping | undefined {
  return STYLE_PROPERTY_MAPPINGS[name]
}

export function consumesStyleProperty(name: string): boolean {
  const kind = stylePropertyMapping(name)?.kind
  return kind === 'css' || kind === 'composition'
}

export function localStyleOverrides(values: Record<string, string>, base: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(values).filter(([name, value]) => {
      // An unstyled run inherits from its paragraph even when its explicit value matches the character root.
      if (name === 'Capitalization') return true
      return stylePropertyMapping(name)?.kind !== 'non-formatting' && value !== base[name]
    }),
  )
}
