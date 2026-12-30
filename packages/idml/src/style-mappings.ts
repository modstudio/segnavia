export type StylePropertyMapping =
  | { kind: 'css'; css: string }
  | { kind: 'direction' | 'language' | 'font' | 'columns' | 'composition' | 'non-formatting' }

const css = (name: string): StylePropertyMapping => ({ kind: 'css', css: name })
const nonFormatting: StylePropertyMapping = { kind: 'non-formatting' }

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
  ParagraphShadingOn: css('paragraph-shading'),
  ParagraphShadingColor: css('paragraph-shading'),
  ParagraphShadingTint: css('paragraph-shading'),
  ParagraphShadingTopOffset: css('paragraph-shading'),
  ParagraphShadingBottomOffset: css('paragraph-shading'),
  ParagraphShadingLeftOffset: css('paragraph-shading'),
  ParagraphShadingRightOffset: css('paragraph-shading'),
  ParagraphShadingTopLeftCornerOption: css('paragraph-shading'),
  ParagraphShadingTopLeftCornerRadius: css('paragraph-shading'),
  ParagraphShadingTopRightCornerOption: css('paragraph-shading'),
  ParagraphShadingTopRightCornerRadius: css('paragraph-shading'),
  ParagraphShadingBottomLeftCornerOption: css('paragraph-shading'),
  ParagraphShadingBottomLeftCornerRadius: css('paragraph-shading'),
  ParagraphShadingBottomRightCornerOption: css('paragraph-shading'),
  ParagraphShadingBottomRightCornerRadius: css('paragraph-shading'),
  ParagraphShadingWidth: css('paragraph-shading'),
  ParagraphShadingTopOrigin: css('paragraph-shading'),
  ParagraphShadingBottomOrigin: css('paragraph-shading'),
  ParagraphShadingClipToFrame: css('paragraph-shading'),
  ParagraphShadingSuppressPrinting: css('paragraph-shading'),
  ...Object.fromEntries(
    [
      'On',
      'Color',
      'Tint',
      'Type',
      'Width',
      'GapColor',
      'GapTint',
      'StrokeEndCap',
      'StrokeEndJoin',
      'TopOrigin',
      'BottomOrigin',
      ...['Top', 'Bottom', 'Left', 'Right'].flatMap((side) => [`${side}Offset`, `${side}LineWeight`]),
      ...['TopLeft', 'TopRight', 'BottomLeft', 'BottomRight'].flatMap((corner) => [`${corner}CornerOption`, `${corner}CornerRadius`]),
    ].map((name) => [`ParagraphBorder${name}`, css('paragraph-border')]),
  ),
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

export function stylePropertyMapping(name: string): StylePropertyMapping | undefined {
  return STYLE_PROPERTY_MAPPINGS[name]
}

export function consumesStyleProperty(name: string): boolean {
  const kind = stylePropertyMapping(name)?.kind
  return kind === 'css' || kind === 'composition'
}
