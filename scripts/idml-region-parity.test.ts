// The IDML import positions margin frames against its own copy of the region
// boxes the layout draws, because idml may not import layout. A frame that fills
// a layout box must land in that region at its origin.
import { expect, test } from 'bun:test'
import { MM_PER_PT, type RegionEdge, type TextDirection } from '@segnavia/format'
import { importIdml } from '@segnavia/idml'
import { type RegionBox, regionBox } from '@segnavia/layout'
import { storedZip } from './stored-zip.ts'

type Face = 'recto' | 'verso'

const size = 100
const physical = { top: 10, bottom: 14, left: 8, right: 6 }
const textArea = { width: size - physical.left - physical.right, height: size - physical.top - physical.bottom }
const regions: { name: string; edge: RegionEdge }[] = [
  { name: 'head', edge: 'blockStart' },
  { name: 'foot', edge: 'blockEnd' },
  { name: 'inside', edge: 'inlineStart' },
  { name: 'outside', edge: 'inlineEnd' },
]

function pageSide(direction: TextDirection, face: Face): 'left' | 'right' {
  return (direction === 'ltr') === (face === 'recto') ? 'right' : 'left'
}

function layoutBox(edge: RegionEdge, direction: TextDirection, face: Face): RegionBox {
  const onLeft = pageSide(direction, face) === 'left'
  const margin = {
    blockStart: physical.top,
    blockEnd: physical.bottom,
    inlineStart: onLeft ? physical.right : physical.left,
    inlineEnd: onLeft ? physical.left : physical.right,
  }
  return regionBox(edge, margin, textArea, { direction, face })
}

const offset = (direction: TextDirection, face: Face) => (pageSide(direction, face) === 'left' ? 0 : size)

function page(id: string, x: number, applied = ''): string {
  const margins = `Top="${String(physical.top)}" Bottom="${String(physical.bottom)}"`
  const sides = `Left="${String(physical.left)}" Right="${String(physical.right)}"`
  const geometry = `GeometricBounds="0 0 ${String(size)} ${String(size)}" ItemTransform="1 0 0 1 ${String(x)} 0"`
  return `<Page Self="${id}"${applied} ${geometry}><MarginPreference ${margins} ${sides}/></Page>`
}

function frame(story: string, x: number, box: RegionBox): string {
  const corners = [`${String(box.left)} ${String(box.top)}`, `${String(box.left + box.width)} ${String(box.top + box.height)}`]
  const anchors = corners.map((corner) => `<PathPointType Anchor="${corner}"/>`).join('')
  const attributes = `Self="${story}-frame" ParentStory="${story}" ItemTransform="1 0 0 1 ${String(x)} 0"`
  return `<TextFrame ${attributes}><PathGeometry>${anchors}</PathGeometry></TextFrame>`
}

function story(id: string) {
  const range = `<CharacterStyleRange><Content>${id}</Content></CharacterStyleRange>`
  return { name: `Stories/${id}.xml`, content: `<Story Self="${id}"><ParagraphStyleRange>${range}</ParagraphStyleRange></Story>` }
}

function idmlPackage(direction: TextDirection): Uint8Array {
  const binding = direction === 'rtl' ? 'RightToLeft' : 'LeftToRight'
  const preferences = `<DocumentPreference PageWidth="${String(size)}" PageHeight="${String(size)}" PageBinding="${binding}"/>`
  const sources = '<idPkg:Spread src="Spreads/body.xml"/><idPkg:MasterSpread src="MasterSpreads/m.xml"/>'
  const framed = (['recto', 'verso'] as const).flatMap((face) =>
    regions.map(({ name, edge }) => ({ id: `${face}-${name}`, face, box: layoutBox(edge, direction, face) })),
  )
  const frames = framed.map(({ id, face, box }) => frame(id, offset(direction, face), box)).join('')
  const applied = ' AppliedMaster="m"'
  const bodyBox = { left: 20, top: 20, width: 60, height: 60 }
  const body = `${page('one', 0, applied)}${page('two', size, applied)}${frame('body', 0, bodyBox)}${frame('body', size, bodyBox)}`
  return storedZip([
    { name: 'mimetype', content: 'application/vnd.adobe.indesign-idml-package' },
    { name: 'designmap.xml', content: `<Document Self="parity">${preferences}${sources}</Document>` },
    { name: 'Spreads/body.xml', content: `<Spread Self="body">${body}</Spread>` },
    {
      name: 'MasterSpreads/m.xml',
      content: `<MasterSpread Self="m" Name="M">${page('m-left', 0)}${page('m-right', size)}${frames}</MasterSpread>`,
    },
    story('body'),
    ...framed.map(({ id }) => story(id)),
  ])
}

const millimetres = (points: number) => `${String(Number((points * MM_PER_PT).toFixed(6)))}mm`

// What the import placed in each region: its edge, its frame's CSS and whose frame it holds.
async function importedRegions(direction: TextDirection, face: Face) {
  const { document } = await importIdml(idmlPackage(direction))
  const parent = document.parentPages.find((candidate) => candidate.name === `idml-m-${face}`)
  const css = document.style?.css ?? ''
  return regions.map(({ name }) => {
    const region = parent?.regions[name]
    const className = /idml-master-frame-\d+/.exec(region?.html ?? '')?.[0]
    const rule = new RegExp(`\\.${String(className)}\\)\\{([^}]*)\\}`).exec(css)?.[1]
    return { name, edge: region?.edge, rule, holds: region?.html.includes(`${face}-${name}`) }
  })
}

test.each([
  { direction: 'ltr', face: 'recto' },
  { direction: 'ltr', face: 'verso' },
  { direction: 'rtl', face: 'recto' },
  { direction: 'rtl', face: 'verso' },
] as const)('imports margin frames into the layout region boxes on a $direction $face page', async ({ direction, face }) => {
  const placed = await importedRegions(direction, face)
  const expected = regions.map(({ name, edge }) => {
    const box = layoutBox(edge, direction, face)
    const inline = `inset-inline-start:0mm;inline-size:${millimetres(box.width)}`
    const block = `inset-block-start:0mm;block-size:${millimetres(box.height)}`
    return { name, edge, rule: `position:absolute;${inline};${block}`, holds: true }
  })
  expect(placed).toEqual(expected)
})
