import { type Book, type BookSection, type BookSectionEntry, languageDirection, plainText, resolveDirection } from '@segnavia/format'
import { textStyleClass } from '../style-names.ts'
import { scopeSection } from './book-continue.ts'
import type { DocumentBuild } from './book-document.ts'
import type { BuiltSection } from './book-held.ts'
import { attachPendingPartHeadings, partNames } from './book-part-build.ts'
import { encodedPartNumbers } from './book-part-values.ts'
import { element, text } from './dom.ts'
import { runTextNodes } from './run-nodes.ts'

function addOpener(
  section: BuiltSection,
  entry: Pick<BookSection, 'opener' | 'title' | 'dir' | 'lang'>,
  book: Pick<Book, 'dir' | 'lang' | 'openerStyles'>,
): void {
  const { opener, title } = entry
  if (!opener || title === undefined) return
  const direction = entry.dir ?? languageDirection(entry.lang) ?? book.dir
  const heading = element('h1', { dir: resolveDirection(direction, entry.lang ?? book.lang, plainText(title)) }, runTextNodes(title))
  const styles = book.openerStyles
  if (styles?.title) heading.attribs['class'] = textStyleClass(styles.title)
  const paragraph = (value: string, base: string, style?: string) => {
    const classes = style ? [base, textStyleClass(style)] : [base]
    return element('p', { class: classes.join(' '), dir: resolveDirection(entry.dir, entry.lang, value) }, [text(value)])
  }
  const words = [heading]
  if (opener.kavana) {
    words.push(paragraph(opener.kavana, 'segnavia-kavana', styles?.kavana))
    section.info.kavana = opener.kavana
    section.node.attribs['data-segnavia-kavana'] = opener.kavana
  }
  const src = opener.artwork?.src.trim()
  if (src) {
    // Both grid items occupy the same cell. The later layer covers the entire in-flow copy.
    const image = element('img', {
      src,
      alt: '',
      style:
        'display:block;inline-size:100%;min-inline-size:0;' +
        (opener.height ? `block-size:${opener.height};object-fit:contain;` : 'block-size:auto;'),
    })
    const artwork = element('div', { style: 'grid-area:1/1;min-inline-size:0;background:Canvas;display:grid;align-items:center' }, [image])
    const copy = element('div', { style: 'grid-area:1/1;min-inline-size:0;align-self:center' }, words)
    section.node.children.unshift(
      element(
        'div',
        {
          class: 'segnavia-opener',
          style: 'display:grid;grid-template-columns:minmax(0,1fr);break-inside:avoid;break-after:avoid',
        },
        [copy, artwork],
      ),
    )
  } else {
    section.node.children.unshift(...words)
  }
  if (opener.description) {
    const description = paragraph(opener.description, 'segnavia-opener-description', styles?.description)
    section.node.children.splice(src ? 1 : words.length, 0, description)
  }
}

export function decorateSection(sectionEntry: BookSectionEntry, build: DocumentBuild, book: Book): void {
  const section = build.sections.at(-1)
  if (!section) return
  const { entry } = sectionEntry
  scopeSection(section, sectionEntry)
  if ('opener' in entry) addOpener(section, entry, book)
  const number = build.structureNumbers.get(sectionEntry.id)?.text
  if (number !== undefined) {
    section.node.attribs['data-segnavia-section-number'] = number
    section.info.number = number
  }
  if (sectionEntry.ancestry.length > 0) {
    const parts = partNames(sectionEntry.ancestry)
    const partNumbers = Object.fromEntries(
      sectionEntry.ancestry.flatMap((part) => {
        const text = build.structureNumbers.get(part.id)?.text
        return text === undefined ? [] : [[part.name, text]]
      }),
    )
    section.node.attribs['data-segnavia-parts'] = JSON.stringify({
      ...parts,
      ...encodedPartNumbers(partNumbers),
    })
    section.info.parts = parts
    if (Object.keys(partNumbers).length > 0) section.info.partNumbers = partNumbers
  }
  attachPendingPartHeadings(build, sectionEntry, section.info.id)
}
