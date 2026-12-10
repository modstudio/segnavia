import type { DocumentNodeType } from './document-op-model.ts'
import type { DocumentKind } from './document-profile.ts'

export const HEBREW = 'בְּרֵאשִׁ֖ית בָּרָ֣א'

type Sample = (seed: number) => Record<string, unknown>
export const DOCUMENT_NODE_SAMPLES: Record<DocumentNodeType, Sample> = {
  division: (seed) => ({
    type: 'division',
    id: `division-${String(seed)}`,
    name: 'body',
    children: [{ type: 'flow', id: `division-flow-${String(seed)}`, title: 'Flow', html: HEBREW }],
  }),
  part: (seed) => ({
    type: 'part',
    id: `part-${String(seed)}`,
    name: 'part',
    children: [{ type: 'flow', id: `part-flow-${String(seed)}`, title: 'Flow', html: HEBREW }],
  }),
  section: (seed) => ({
    type: 'section',
    id: `section-${String(seed)}`,
    title: 'Section',
    children: [{ type: 'flow', id: `section-flow-${String(seed)}`, html: HEBREW }],
  }),
  flow: (seed) => ({ type: 'flow', id: `flow-${String(seed)}`, title: 'Flow', html: HEBREW }),
  page: (seed) => ({ type: 'page', id: `page-${String(seed)}`, body: { html: HEBREW } }),
  slide: (seed) => ({ type: 'slide', id: `slide-${String(seed)}`, content: { kind: 'html', html: HEBREW }, notes: HEBREW }),
  placed: (seed) => ({ type: 'placed', id: `placed-${String(seed)}`, kind: 'page', address: 'asset' }),
  contents: (seed) => ({ type: 'contents', id: `contents-${String(seed)}`, title: 'Contents' }),
  record: (seed) => ({ type: 'record', id: `record-${String(seed)}`, template: 'body', values: { name: HEBREW } }),
  item: (seed) => ({ type: 'item', id: `item-${String(seed)}`, kind: 'page', address: 'asset', x: 0, y: 0, width: 10 }),
  label: (seed) => ({ type: 'label', id: `label-${String(seed)}`, text: HEBREW, x: 1, y: 2 }),
  boardSection: (seed) => ({
    type: 'boardSection',
    id: `board-section-${String(seed)}`,
    title: 'Section',
    rectangle: { x: 0, y: 0, width: 20, height: 20 },
    items: [],
  }),
  parentPage: (seed) => ({
    type: 'parentPage',
    id: `parent-${String(seed)}`,
    name: 'body',
    geometry: {},
    regions: { side: { edge: 'inlineEnd', html: HEBREW } },
  }),
  template: (seed) => ({ type: 'template', id: `template-${String(seed)}`, name: 'body', html: HEBREW }),
  noteSeries: (seed) => ({
    type: 'noteSeries',
    id: `notes-${String(seed)}`,
    name: `notes-${String(seed)}`,
    placement: 'book',
    numbering: 'book',
  }),
  variable: (seed) => ({ type: 'variable', id: `variable-${String(seed)}`, name: 'folio', kind: 'folio' }),
  headTemplate: (seed) => ({
    type: 'headTemplate',
    id: `head-template-${String(seed)}`,
    name: `head-${String(seed)}`,
    parts: [{ variable: 'folio' }],
  }),
  condition: (seed) => ({ type: 'condition', id: `condition-${String(seed)}`, name: 'edition' }),
  edition: (seed) => ({ type: 'edition', id: `edition-${String(seed)}`, name: 'teacher', conditions: [] }),
}

function bookChildren(seed: number): Record<string, unknown>[] {
  return [
    {
      type: 'part',
      id: `part-a-${String(seed)}`,
      name: 'a',
      title: 'Part',
      html: HEBREW,
      children: [
        {
          type: 'section',
          id: `section-a-${String(seed)}`,
          title: 'A',
          children: [{ type: 'flow', id: `flow-a-${String(seed)}`, html: HEBREW }],
        },
      ],
    },
    {
      type: 'part',
      id: `part-b-${String(seed)}`,
      name: 'b',
      children: [
        {
          type: 'section',
          id: `section-b-${String(seed)}`,
          title: 'B',
          children: [{ type: 'flow', id: `flow-b-${String(seed)}`, html: HEBREW }],
        },
      ],
    },
  ]
}

function bookDocument(common: Record<string, unknown>, seed: number): Record<string, unknown> {
  return {
    ...common,
    title: 'Book',
    mode: 'paginated',
    page: { paper: 'a5', margin: { blockStart: 12, blockEnd: 12, inlineStart: 12, inlineEnd: 12 } },
    style: { css: 'body{}' },
    children: bookChildren(seed),
    parentPages: [
      {
        type: 'parentPage',
        id: `base-parent-${String(seed)}`,
        name: 'body',
        geometry: {},
        regions: { head: { edge: 'blockStart', html: HEBREW } },
      },
    ],
    templates: [
      {
        type: 'template',
        id: `base-template-${String(seed)}`,
        name: 'body',
        html: HEBREW,
        slots: [{ key: 'name', label: 'Name', type: 'text' }],
      },
    ],
    noteSeries: [{ type: 'noteSeries', id: `base-notes-${String(seed)}`, name: 'notes', placement: 'book', numbering: 'book' }],
  }
}

export function baseDocument(kind: DocumentKind, seed: number): Record<string, unknown> {
  const common = { type: 'document', id: kind === 'page' ? `page-document-${String(seed)}` : `${kind}-${String(seed)}`, kind }
  if (kind === 'book') return bookDocument(common, seed)
  if (kind === 'deck')
    return { ...common, title: 'Deck', children: [DOCUMENT_NODE_SAMPLES.slide(seed), DOCUMENT_NODE_SAMPLES.slide(seed + 10_000)] }
  if (kind === 'page') return { ...common, style: { fonts: {} }, children: [DOCUMENT_NODE_SAMPLES.page(seed)] }
  if (kind === 'printed')
    return {
      ...common,
      print: { paper: 'a4' },
      parentRules: [{ parent: 'body' }],
      style: { fonts: {} },
      parentPages: [
        {
          type: 'parentPage',
          id: `printed-parent-${String(seed)}`,
          name: 'body',
          geometry: {},
          regions: { foot: { edge: 'blockEnd', html: HEBREW } },
        },
      ],
      children: [DOCUMENT_NODE_SAMPLES.page(seed)],
    }
  return {
    ...common,
    title: 'Board',
    settings: { dir: 'rtl' },
    children: [
      DOCUMENT_NODE_SAMPLES.item(seed),
      DOCUMENT_NODE_SAMPLES.label(seed),
      DOCUMENT_NODE_SAMPLES.label(seed + 10_000),
      DOCUMENT_NODE_SAMPLES.boardSection(seed),
    ],
  }
}
