// What each styled element of an imported package receives, whichever part of the
// style sheet carries a declaration: the compiled text styles and the free CSS,
// read in cascade order.
import { expect, test } from 'bun:test'
import { compileStyleSheet } from '@segnavia/html'
import { type ChildNode, type Element, isTag } from 'domhandler'
import { parseDocument } from 'htmlparser2'
import { importIdml } from './import.ts'
import { testZip } from './zip.test-helper.ts'

// The declarations every descendant of the base paragraph style shares.
const INHERITED = [
  '--segnavia-composer:paragraph',
  'break-after:avoid',
  'font-family:var(--segnavia-font-body)',
  'font-weight:400',
  'text-indent:6pt',
]

const EXPECTED: Record<string, string[]> = {
  'p base': [
    ...INHERITED,
    '--segnavia-hyphenate:true',
    'color:#000',
    'font-size:12pt',
    'font-style:italic',
    'line-height:15pt',
    'margin-block-start:4pt',
    'padding-inline-start:8pt',
    'text-align:end',
  ],
  'p centred': [
    ...INHERITED,
    '--segnavia-hyphenate:true',
    'color:rgb(255 0 0)',
    'font-size:12pt',
    'font-style:italic',
    'line-height:1.3',
    'margin-block-start:4pt',
    'padding-inline-start:8pt',
    'text-align:center',
  ],
  'p ltr': [
    ...INHERITED,
    '--segnavia-hyphenate:true',
    'color:#000',
    'font-size:12pt',
    'font-style:italic',
    'line-height:15pt',
    'margin-block-start:4pt',
    'padding-inline-end:8pt',
    'text-align:start',
  ],
  'p normal': ['--segnavia-hyphenate:true', 'font-family:var(--segnavia-font-body)', 'font-size:9pt', 'font-weight:400'],
  'p overridden': [
    ...INHERITED,
    '--segnavia-hyphenate:true',
    'color:#000',
    'font-size:20pt',
    'font-style:italic',
    'line-height:15pt',
    'margin-block-start:4pt',
    'padding-inline-start:8pt',
    'text-align:center',
  ],
  'p plain': [
    ...INHERITED,
    '--segnavia-hyphenate:true',
    'color:#000',
    'font-size:12pt',
    'line-height:15pt',
    'margin-block-end:2pt',
    'margin-block-start:4pt',
    'padding-inline-start:8pt',
    'text-align:end',
  ],
  'p root': ['font-family:var(--segnavia-font-body)', 'font-weight:400'],
  'p shaded': [
    ...INHERITED,
    '--segnavia-hyphenate:false',
    '--segnavia-word-spacing:85% 100% 133%',
    'background-color:#ff0000',
    'color:#000',
    'font-size:12pt',
    'font-style:italic',
    'line-height:15pt',
    'margin-block-start:3pt',
    'padding-block-end:0pt',
    'padding-block-start:1pt',
    'padding-inline-end:0pt',
    'padding-inline-start:8pt',
    'text-align:end',
  ],
  'p spot': [
    ...INHERITED,
    '--segnavia-hyphenate:true',
    'font-size:12pt',
    'font-style:italic',
    'line-height:15pt',
    'margin-block-start:4pt',
    'padding-inline-start:8pt',
    'text-align:end',
  ],
  'span base': ['color:#000', 'font-family:var(--segnavia-font-body)', 'font-size:11pt', 'font-weight:700'],
  'span centred': [],
  'span ltr': [],
  'span normal': [],
  'span overridden': [],
  'span plain': [
    'color:rgb(255 0 0)',
    'font-family:var(--segnavia-font-body)',
    'font-size:11pt',
    'font-weight:700',
    'letter-spacing:0.05em',
    'margin-block-end:3pt',
    'text-decoration-line:underline',
  ],
  'span root': [],
  'span shaded': [],
  'span spot': [],
}

const paragraph = (id: string, name: string, attributes: string, basedOn?: string): string =>
  `<ParagraphStyle Self="${id}" Name="${name}" ${basedOn ? `BasedOn="${basedOn}"` : ''} ${attributes}/>`

const BASE = [
  'PointSize="12" Leading="15" Justification="LeftAlign" FontStyle="Italic" FillColor="Color/Black"',
  'SpaceBefore="4" FirstLineIndent="6" RightIndent="8" KeepWithNext="1" Composer="HL Composer Optyca"',
].join(' ')

const SHADED = [
  'ParagraphShadingOn="true" ParagraphShadingColor="Color/Red" ParagraphShadingTopOffset="1"',
  'MinimumWordSpacing="85" Hyphenation="false"',
].join(' ')

const STYLES = [
  '<idPkg:Styles><RootCharacterStyleGroup>',
  '<CharacterStyle Self="c0" Name="$ID/[No character style]"/>',
  '<CharacterStyle Self="strong" Name="Strong" FontStyle="Bold" AppliedFont="Face" FillColor="Color/Black" PointSize="11"/>',
  '<CharacterStyle Self="red" Name="Red" BasedOn="strong" FillColor="Color/Red" Tracking="50" SpaceAfter="3" Underline="true"/>',
  '</RootCharacterStyleGroup><RootParagraphStyleGroup>',
  paragraph('root', '$ID/[No paragraph style]', 'ParagraphDirection="RightToLeftDirection" AppliedFont="Face" FontStyle="Regular"'),
  paragraph('normal', '$ID/NormalParagraphStyle', 'PointSize="9" Hyphenation="true"', 'root'),
  paragraph('base', 'Group:Base', BASE, 'normal'),
  paragraph('plain', 'Plain child', 'FontStyle="Regular" SpaceAfter="2"', 'base'),
  paragraph('ltr', 'Left child', 'ParagraphDirection="LeftToRightDirection"', 'base'),
  paragraph('centred', 'Centred', 'Justification="CenterAlign" Leading="Auto" AutoLeading="130" FillColor="Color/Red"', 'base'),
  paragraph('shaded', 'Shaded', SHADED, 'base'),
  paragraph('spot', 'Spot', 'FillColor="Color/Spot"', 'base'),
  '</RootParagraphStyleGroup></idPkg:Styles>',
].join('')

const range = (style: string, text: string, attributes = '', character = 'c0'): string =>
  [
    `<ParagraphStyleRange AppliedParagraphStyle="${style}" ${attributes}>`,
    `<CharacterStyleRange AppliedCharacterStyle="${character}"><Content>${text}</Content></CharacterStyleRange>`,
    '</ParagraphStyleRange>',
  ].join('')

const STORY = [
  '<Story Self="story">',
  range('root', 'root'),
  range('normal', 'normal'),
  range('base', 'base', '', 'strong'),
  range('plain', 'plain', '', 'red'),
  range('ltr', 'ltr'),
  range('centred', 'centred'),
  range('shaded', 'shaded'),
  range('spot', 'spot'),
  range('base', 'overridden', 'PointSize="20" Justification="CenterAlign"'),
  '</Story>',
].join('')

const DESIGNMAP = [
  '<Document Self="characterization">',
  '<DocumentPreference PageWidth="396" PageHeight="612" FacingPages="false" PageBinding="RightToLeft"/>',
  '<idPkg:Spread src="Spreads/Spread.xml"/><idPkg:Styles src="Resources/Styles.xml"/><idPkg:Story src="Stories/Story.xml"/>',
  '</Document>',
].join('')

const GRAPHIC = [
  '<idPkg:Graphic><Color Self="Color/Red" Name="Red" Model="Process" Space="RGB" ColorValue="255 0 0"/>',
  '<Color Self="Color/Spot" Name="Ink" Model="Spot"/></idPkg:Graphic>',
].join('')

async function imported() {
  const spread = '<Spread Self="s"><Page Self="p" GeometricBounds="0 0 612 396"/><TextFrame ParentStory="story"/></Spread>'
  const bytes = await testZip([
    { name: 'mimetype', content: 'application/vnd.adobe.indesign-idml-package' },
    { name: 'designmap.xml', content: DESIGNMAP },
    { name: 'Spreads/Spread.xml', content: spread },
    { name: 'Resources/Styles.xml', content: STYLES },
    { name: 'Resources/Graphic.xml', content: GRAPHIC },
    { name: 'Stories/Story.xml', content: STORY },
  ])
  return importIdml(bytes, { font: () => ({ app: 'body' }) })
}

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

async function received(): Promise<Record<string, string[]>> {
  const { document } = await imported()
  const compiled = compileStyleSheet({ document: document.style ?? {} })
  if (!compiled.ok) throw new Error(compiled.refusal)
  const rules = [...compiled.sheets.join('').matchAll(/\.([\w-]+)\{([^{}]*)\}/g)]
  const output: Record<string, string[]> = {}
  for (const element of elements(parseDocument(htmlStrings(document.children).join('')).children)) {
    const classes = element.attribs['class']?.split(' ') ?? []
    if (classes.length === 0) continue
    const declarations = new Map<string, string>()
    for (const [, selector, body] of rules) {
      if (!classes.includes(selector ?? '')) continue
      for (const declaration of (body ?? '').split(';').filter(Boolean)) {
        const colon = declaration.indexOf(':')
        declarations.set(declaration.slice(0, colon), declaration.slice(colon + 1))
      }
    }
    output[`${element.name} ${text(element)}`] = [...declarations].map(([property, value]) => `${property}:${value}`).sort()
  }
  return output
}

test('gives every styled element the declarations of its IDML styles and overrides', async () => {
  const actual = await received()
  const sorted = Object.fromEntries(Object.entries(EXPECTED).map(([name, values]) => [name, [...values].sort()]))
  expect(actual).toEqual(sorted)
})
