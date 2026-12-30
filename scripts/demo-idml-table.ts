import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { bookFromDocument } from '@segnavia/format'
import { bookValueDocument } from '@segnavia/frame/book-document'
import { newNonce } from '@segnavia/frame/bridge'
import { importIdml } from '@segnavia/idml'
import { storedZip } from './stored-zip.ts'

const mimetype = 'application/vnd.adobe.indesign-idml-package'

function paragraph(text: string): string {
  return `<ParagraphStyleRange AppliedParagraphStyle="body"><CharacterStyleRange><Content>${text}</Content></CharacterStyleRange></ParagraphStyleRange>`
}

function longTable(): string {
  const cells = [`<Cell Name="0:0">${paragraph('Heading')}</Cell>`, `<Cell Name="1:0">${paragraph('Value')}</Cell>`]
  for (let row = 1; row <= 48; row += 1) {
    if (row === 1) cells.push(`<Cell Name="0:${row}" ColumnSpan="2">${paragraph('Spanning row')}</Cell>`)
    else cells.push(`<Cell Name="0:${row}">${paragraph(`Row ${row}`)}</Cell>`, `<Cell Name="1:${row}">${paragraph(String(row))}</Cell>`)
  }
  const rows = Array.from({ length: 49 }, () => '<Row SingleRowHeight="18" AutoGrow="false"/>').join('')
  return `<Table AppliedTableStyle="long" HeaderRowCount="1" BodyRowCount="48"><Column SingleColumnWidth="100"/><Column SingleColumnWidth="70"/>${cells.join('')}${rows}</Table>`
}

function rtlTable(): string {
  return `<Table AppliedTableStyle="rtl" BodyRowCount="1" TableDirection="RightToLeft"><Column SingleColumnWidth="80"/><Column SingleColumnWidth="80"/><Cell Name="0:0">${paragraph('RTL first')}</Cell><Cell Name="1:0">${paragraph('RTL second')}</Cell><Row/></Table>`
}

export async function buildIdmlTableDemo(site: string): Promise<void> {
  const designmap =
    '<Document Self="IDML tables"><DocumentPreference PageWidth="300" PageHeight="400" FacingPages="false"/><MarginPreference Top="24" Bottom="24" Left="24" Right="24"/><idPkg:Spread src="Spreads/Spread.xml"/><idPkg:Styles src="Resources/Styles.xml"/></Document>'
  const styles =
    '<idPkg:Styles><RootParagraphStyleGroup><ParagraphStyle Self="body" Name="Body" PointSize="10" Leading="12"/></RootParagraphStyleGroup><RootTableStyleGroup><TableStyle Self="long" Name="Long table"/><TableStyle Self="rtl" Name="RTL"/></RootTableStyleGroup></idPkg:Styles>'
  const story = `<Story Self="table-story"><ParagraphStyleRange AppliedParagraphStyle="body"><CharacterStyleRange><Content></Content>${longTable()}${rtlTable()}</CharacterStyleRange></ParagraphStyleRange></Story>`
  const spread =
    '<Spread Self="spread"><Page Self="page" GeometricBounds="0 0 400 300"/><TextFrame ParentStory="table-story"><PathGeometry><PathPointType Anchor="24 24"/><PathPointType Anchor="376 276"/></PathGeometry></TextFrame></Spread>'
  const bytes = storedZip([
    { name: 'mimetype', content: mimetype },
    { name: 'designmap.xml', content: designmap },
    { name: 'Spreads/Spread.xml', content: spread },
    { name: 'Resources/Styles.xml', content: styles },
    { name: 'Stories/Story.xml', content: story },
  ])
  const { document } = await importIdml(bytes)
  const book = bookFromDocument(document)
  writeFileSync(
    path.join(site, 'book-idml-table.html'),
    bookValueDocument(book, { nonce: newNonce(), css: ':where(table){font:12px/1.2 sans-serif}' }),
  )
}
