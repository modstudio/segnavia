// The box each shaded paragraph of an imported package is drawn with, whichever part of
// the style sheet says it: typed text styles or free CSS, read in cascade order.
import { expect, test } from 'bun:test'
import { compileStyleSheet } from '@segnavia/html'
import { type ChildNode, type Element, isTag } from 'domhandler'
import { parseDocument } from 'htmlparser2'
import { importIdml } from './import.ts'
import { testZip } from './zip.test-helper.ts'

const paragraph = (id: string, attributes: string, basedOn?: string): string =>
  `<ParagraphStyle Self="${id}" Name="${id}" ${basedOn ? `BasedOn="${basedOn}"` : ''} ${attributes}/>`

const corners = (radius: number[]): string =>
  ['TopLeft', 'TopRight', 'BottomLeft', 'BottomRight']
    .map(
      (corner, index) =>
        `ParagraphShading${corner}CornerOption="RoundedCorner" ParagraphShading${corner}CornerRadius="${String(radius[index] ?? 0)}"`,
    )
    .join(' ')

const offsets = (top: number, bottom: number, left: number, right: number): string =>
  `ParagraphShadingTopOffset="${String(top)}" ParagraphShadingBottomOffset="${String(bottom)}" ` +
  `ParagraphShadingLeftOffset="${String(left)}" ParagraphShadingRightOffset="${String(right)}"`

const SHADED = 'ParagraphShadingOn="true" ParagraphShadingColor="Color/Ink" ParagraphShadingTint="10"'

const STYLES = [
  '<idPkg:Styles><RootParagraphStyleGroup>',
  paragraph('root', 'ParagraphDirection="RightToLeftDirection"').replace('Name="root"', 'Name="$ID/[No paragraph style]"'),
  paragraph('even', `${SHADED} ${offsets(2, 2, 2, 2)} ${corners([3, 3, 3, 3])} SpaceBefore="15" SpaceAfter="8"`, 'root'),
  paragraph('uneven', `${SHADED} ${offsets(10, 12, 0.5, 0)} ${corners([2, 2, 2, 2])} LeftIndent="14" RightIndent="3"`, 'root'),
  paragraph('mixed', `${SHADED} ${offsets(1, 1, 0, 0)} ${corners([1, 2, 3, 4])}`, 'root'),
  paragraph('flat', SHADED, 'root'),
  paragraph('child', 'ParagraphShadingTint="50"', 'even'),
  paragraph('corner', 'ParagraphShadingTopLeftCornerRadius="9"', 'even'),
  paragraph('off', 'ParagraphShadingOn="false"', 'even'),
  '</RootParagraphStyleGroup></idPkg:Styles>',
].join('')

const range = (style: string, text: string, attributes = ''): string =>
  [
    `<ParagraphStyleRange AppliedParagraphStyle="${style}" ${attributes}>`,
    `<CharacterStyleRange><Content>${text}</Content></CharacterStyleRange><Br/>`,
    '</ParagraphStyleRange>',
  ].join('')

const STORY = [
  '<Story Self="story">',
  ...['even', 'uneven', 'mixed', 'flat', 'child', 'corner', 'off'].map((style) => range(style, style)),
  range('even', 'wider', 'ParagraphShadingLeftOffset="6"'),
  range('even', 'unshaded', 'ParagraphShadingOn="false"'),
  '</Story>',
].join('')

const DESIGNMAP = [
  '<Document Self="boxes">',
  '<DocumentPreference PageWidth="396" PageHeight="612" FacingPages="false" PageBinding="RightToLeft"/>',
  '<idPkg:Spread src="Spreads/Spread.xml"/><idPkg:Styles src="Resources/Styles.xml"/><idPkg:Story src="Stories/Story.xml"/>',
  '</Document>',
].join('')

const GRAPHIC = '<idPkg:Graphic><Color Self="Color/Ink" Name="Ink" Model="Process" Space="RGB" ColorValue="200 40 0"/></idPkg:Graphic>'

function htmlStrings(value: unknown): string[] {
  if (typeof value !== 'object' || value === null) return []
  return Object.entries(value).flatMap(([key, child]) => (key === 'html' && typeof child === 'string' ? [child] : htmlStrings(child)))
}

function elements(nodes: ChildNode[]): Element[] {
  return nodes.filter(isTag).flatMap((node) => [node, ...elements(node.children)])
}

function text(element: Element): string {
  return element.children.map((child) => (isTag(child) ? text(child) : 'data' in child ? child.data : '')).join('')
}

// Hex, rgb() and a tint mixed with white all name one painted color.
function color(value: string): string {
  const mix = /^color-mix\(in srgb, rgb\((.+)\) (\d+)%, #fff\)$/.exec(value)
  if (mix) {
    const share = Number(mix[2]) / 100
    return (mix[1] ?? '')
      .split(' ')
      .map((part) => Math.round(Number(part) * share + 255 * (1 - share)))
      .join(' ')
  }
  const hex = /^#([\da-f]{6})$/i.exec(value)?.[1]
  return hex ? [0, 2, 4].map((at) => String(Number.parseInt(hex.slice(at, at + 2), 16))).join(' ') : value
}

const EXPECTED: Record<string, string[]> = {
  even: [
    'background-color:250 234 230',
    'border-end-end-radius:3pt',
    'border-end-start-radius:3pt',
    'border-start-end-radius:3pt',
    'border-start-start-radius:3pt',
    'margin-block-end:6pt',
    'margin-block-start:13pt',
    'margin-inline-end:-2pt',
    'margin-inline-start:-2pt',
    'padding-block-end:2pt',
    'padding-block-start:2pt',
    'padding-inline-end:2pt',
    'padding-inline-start:2pt',
  ],
  uneven: [
    'background-color:250 234 230',
    'border-end-end-radius:2pt',
    'border-end-start-radius:2pt',
    'border-start-end-radius:2pt',
    'border-start-start-radius:2pt',
    'margin-block-end:-12pt',
    'margin-block-start:-10pt',
    'margin-inline-end:-0.5pt',
    'margin-inline-start:0pt',
    'padding-block-end:12pt',
    'padding-block-start:10pt',
    'padding-inline-end:14.5pt',
    'padding-inline-start:3pt',
  ],
  mixed: [
    'background-color:250 234 230',
    'border-end-end-radius:3pt',
    'border-end-start-radius:4pt',
    'border-start-end-radius:1pt',
    'border-start-start-radius:2pt',
    'margin-block-end:-1pt',
    'margin-block-start:-1pt',
    'margin-inline-end:0pt',
    'margin-inline-start:0pt',
    'padding-block-end:1pt',
    'padding-block-start:1pt',
  ],
  flat: ['background-color:250 234 230'],
  child: [
    'background-color:228 148 128',
    'border-end-end-radius:3pt',
    'border-end-start-radius:3pt',
    'border-start-end-radius:3pt',
    'border-start-start-radius:3pt',
    'margin-block-end:6pt',
    'margin-block-start:13pt',
    'margin-inline-end:-2pt',
    'margin-inline-start:-2pt',
    'padding-block-end:2pt',
    'padding-block-start:2pt',
    'padding-inline-end:2pt',
    'padding-inline-start:2pt',
  ],
  corner: [
    'background-color:250 234 230',
    'border-end-end-radius:3pt',
    'border-end-start-radius:3pt',
    'border-start-end-radius:9pt',
    'border-start-start-radius:3pt',
    'margin-block-end:6pt',
    'margin-block-start:13pt',
    'margin-inline-end:-2pt',
    'margin-inline-start:-2pt',
    'padding-block-end:2pt',
    'padding-block-start:2pt',
    'padding-inline-end:2pt',
    'padding-inline-start:2pt',
  ],
  off: ['margin-block-end:8pt', 'margin-block-start:15pt'],
  wider: [
    'background-color:250 234 230',
    'border-end-end-radius:3pt',
    'border-end-start-radius:3pt',
    'border-start-end-radius:3pt',
    'border-start-start-radius:3pt',
    'margin-block-end:6pt',
    'margin-block-start:13pt',
    'margin-inline-end:-6pt',
    'margin-inline-start:-2pt',
    'padding-block-end:2pt',
    'padding-block-start:2pt',
    'padding-inline-end:6pt',
    'padding-inline-start:2pt',
  ],
  unshaded: [
    'background-color:transparent',
    'margin-block-end:8pt',
    'margin-block-start:15pt',
    'margin-inline-end:0pt',
    'margin-inline-start:0pt',
  ],
}

const BOX = /^(background-color|padding|margin|border)/

// Zero padding and radius are what an element has anyway; a zero margin is not.
function box(declarations: Map<string, string>): string[] {
  return [...declarations]
    .filter(([property, value]) => BOX.test(property) && !(/^(padding|border)/.test(property) && /^0(pt)?$/.test(value)))
    .map(([property, value]) => `${property}:${property === 'background-color' ? color(value) : value}`)
    .sort()
}

function longhands(declaration: string): [string, string][] {
  const colon = declaration.indexOf(':')
  const property = declaration.slice(0, colon)
  const value = declaration.slice(colon + 1)
  if (property !== 'padding') return [[property, value]]
  return ['block-start', 'block-end', 'inline-start', 'inline-end'].map((side) => [`padding-${side}`, value])
}

// What the classes' rules leave on the element, with the padding shorthand spread over its sides.
function cascade(rules: RegExpMatchArray[], classes: string[]): Map<string, string> {
  const declarations = new Map<string, string>()
  for (const [, selector, body] of rules) {
    if (!classes.includes(selector ?? '')) continue
    for (const [property, value] of (body ?? '').split(';').filter(Boolean).flatMap(longhands)) declarations.set(property, value)
  }
  return declarations
}

async function received(): Promise<Record<string, string[]>> {
  const spread = '<Spread Self="s"><Page Self="p" GeometricBounds="0 0 612 396"/><TextFrame ParentStory="story"/></Spread>'
  const bytes = await testZip([
    { name: 'mimetype', content: 'application/vnd.adobe.indesign-idml-package' },
    { name: 'designmap.xml', content: DESIGNMAP },
    { name: 'Spreads/Spread.xml', content: spread },
    { name: 'Resources/Styles.xml', content: STYLES },
    { name: 'Resources/Graphic.xml', content: GRAPHIC },
    { name: 'Stories/Story.xml', content: STORY },
  ])
  const { document } = await importIdml(bytes)
  const compiled = compileStyleSheet({ document: document.style ?? {} })
  if (!compiled.ok) throw new Error(compiled.refusal)
  const rules = [...compiled.sheets.join('').matchAll(/\.([\w-]+)\{([^{}]*)\}/g)]
  const output: Record<string, string[]> = {}
  for (const element of elements(parseDocument(htmlStrings(document.children).join('')).children)) {
    const classes = element.attribs['class']?.split(' ') ?? []
    if (classes.length === 0) continue
    const declarations = cascade(rules, classes)
    output[text(element)] = box(declarations)
  }
  return output
}

test('draws every shaded paragraph with the box its IDML shading describes', async () => {
  expect(await received()).toEqual(EXPECTED)
})
