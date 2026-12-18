import type { DocumentInput } from '@segnavia/format'

export interface AuthorColumnOptions {
  scale: boolean
  hebrew: boolean
  nested?: boolean
  direct?: boolean
  padded?: boolean
  dataColumnsNested?: boolean
}

function authorColumnHtml(contents: string, options: AuthorColumnOptions): string {
  if (options.nested) return '<section><div class="columns"><div class="columns">nested</div></div></section>'
  if (options.dataColumnsNested) return '<section data-columns="2"><div class="columns">nested</div></section>'
  if (options.direct) return `<section class="columns">${contents}</section>`
  return `<section class="wrapper"><div class="columns" data-columns="2">${contents}</div></section>`
}

export function authorColumnDocument(options: AuthorColumnOptions): { document: DocumentInput; markers: string[]; headings: string[] } {
  const markers = Array.from({ length: 80 }, (_, index) => `ENTRY_${String(index + 1).padStart(3, '0')}`)
  const headings = ['HEADING_1', 'HEADING_2', 'HEADING_3', 'HEADING_4']
  const contents = markers
    .map((marker, index) => {
      const heading = index % 20 === 0 ? `<h2>${headings[index / 20] ?? ''}</h2>` : ''
      return `${heading}<div class="group"><div>${marker}</div><div>kept detail ${String(index + 1)}</div></div>`
    })
    .join('')
  const scaleRule = options.scale ? 'inline-size:121.565%;transform:scale(0.8226);transform-origin:top left;' : ''
  const document: DocumentInput = {
    type: 'document',
    kind: 'book',
    metadata: { title: 'Author column windows' },
    mode: 'paginated',
    ...(options.hebrew ? { settings: { lang: 'he' } } : {}),
    page: { paper: 'letter', margin: { blockStart: 18, blockEnd: 18, inlineStart: 20, inlineEnd: 20 } },
    style: {
      css:
        `.wrapper{${scaleRule}}.columns{column-count:2;column-gap:24px${options.padded ? ';padding-inline:18px' : ''}}` +
        '.columns h2{column-span:all;margin:8px 0 4px;background:#000;color:#fff}.group{break-inside:avoid;line-height:18px}',
    },
    children: [
      {
        type: 'division',
        name: 'body',
        children: [
          {
            type: 'section',
            title: 'Columns',
            children: [{ type: 'flow', html: authorColumnHtml(contents, options) }],
          },
        ],
      },
    ],
  }
  return { document, markers, headings }
}
