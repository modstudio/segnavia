export const DOCUMENT_PROFILES = {
  book: {
    printShape: 'press',
    printTrim: "a book's trim is page.paper",
    printTrimSource: 'bookPage',
    children: ['division', 'part', 'section', 'flow', 'page', 'placed', 'contents', 'record'],
    definitions: ['parentPages', 'templates', 'noteSeries', 'variables', 'headTemplates', 'conditions', 'editions'],
    settingsDir: ['ltr', 'rtl', 'auto'],
    settings: ['scripts', 'dir', 'lang', 'lineNumbers', 'sideNotes', 'openerStyles'],
    metadata: ['title', 'authors', 'subject', 'extra'],
    style: ['logo', 'tokens', 'textStyles', 'pageGeometries', 'motifs', 'fonts', 'css'],
    required: ['title', 'mode'],
    childIds: false,
    childCount: null,
    childForms: null,
    topology: 'book',
    pageFields: ['body', 'template', 'regions'],
    sectionFields: [
      'styleSet',
      'opener',
      'title',
      'contentsLabel',
      'subtitle',
      'contents',
      'contentsDepth',
      'opens',
      'numbering',
      'number',
      'parentRules',
      'pageGeometry',
      'template',
    ],
    sectionFieldRemedies: {
      orientation:
        'section field orientation is not allowed in a book; name a pageGeometry declared in style.pageGeometries to clear this refusal',
    },
    sectionChildren: null,
    partFields: ['styleSet', 'title', 'contentsLabel', 'html', 'contents', 'opens', 'numbering', 'number', 'parentRules'],
    numbering: 'book',
    canonicalChildren: null,
    fields: [
      'counters',
      'metadata',
      'title',
      'brand',
      'settings',
      'style',
      'styleSets',
      'deliveries',
      'data',
      'mode',
      'outline',
      'page',
      'numbering',
      'footnotes',
      'endnotes',
      'rectoOpenings',
      'orphans',
      'widows',
      'fragmentation',
      'parentRules',
      'limits',
      'asOf',
      'print',
      'directionTypes',
      'directionLayout',
      'defaultEdition',
    ],
  },
  printed: {
    printShape: 'paper',
    printTrim: "a printed page's trim is its paper",
    printTrimSource: 'print',
    children: ['page', 'section', 'flow', 'record'],
    definitions: ['parentPages', 'templates', 'variables', 'headTemplates', 'conditions', 'editions'],
    settingsDir: ['ltr', 'rtl', 'auto'],
    settings: ['scripts', 'dir', 'lang', 'lineNumbers', 'sideNotes'],
    metadata: [],
    style: ['logo', 'tokens', 'textStyles', 'pageGeometries', 'motifs', 'fonts', 'css'],
    required: ['parentPages', 'parentRules'],
    childIds: false,
    childCount: null,
    childForms: {
      forms: [{ min: 1, nodes: ['page', 'section', 'record'] }],
      message: 'a printed document needs one or more page, section or record children; add one to clear this refusal',
    },
    topology: null,
    pageFields: ['body'],
    sectionFields: ['styleSet', 'title', 'opens', 'numbering', 'parentRules', 'pageGeometry'],
    sectionFieldRemedies: {
      contentsDepth:
        'section field contentsDepth is not allowed in a printed document; ' +
        'remove it because a printed document has no contents to clear this refusal',
      contents: 'section field contents is not allowed in a printed document; remove it to clear this refusal',
      contentsLabel:
        'section field contentsLabel is not allowed in a printed document; ' +
        'remove it because a printed document has no contents to clear this refusal',
      subtitle:
        'section field subtitle is not allowed in a printed document; ' +
        'remove it because a printed document has no contents to clear this refusal',
      template: 'section field template is not allowed in a printed document; remove it to clear this refusal',
      number:
        'section field number is not allowed in a printed document; ' +
        'remove it because a printed document has no chapters to clear this refusal',
      orientation:
        'section field orientation is not allowed in a printed document; ' +
        'name a pageGeometry declared in style.pageGeometries to clear this refusal',
    },
    sectionChildren: {
      forms: [
        { exact: 1, nodes: ['flow'] },
        { min: 1, nodes: ['page'] },
      ],
      message: 'a printed section needs exactly one flow child or one or more page children; replace its children to clear this refusal',
    },
    partFields: [],
    numbering: 'printed',
    canonicalChildren: null,
    fields: [
      'brand',
      'settings',
      'style',
      'styleSets',
      'deliveries',
      'data',
      'size',
      'asOf',
      'print',
      'imposition',
      'counters',
      'numbering',
      'fragmentation',
      'parentRules',
      'outline',
      'limits',
      'directionTypes',
      'directionLayout',
      'defaultEdition',
    ],
  },
  deck: {
    printShape: 'press',
    printTrim: "a deck's trim is its slide size",
    printTrimSource: 'deckSize',
    children: ['slide'],
    definitions: ['conditions', 'editions'],
    settingsDir: ['ltr', 'rtl', 'auto'],
    settings: ['scripts', 'dir', 'lang'],
    metadata: ['title'],
    style: ['logo', 'tokens', 'textStyles', 'fonts', 'css'],
    required: ['title'],
    childIds: true,
    childCount: { min: 1, node: 'slide' },
    childForms: null,
    topology: null,
    pageFields: [],
    sectionFields: [],
    sectionFieldRemedies: {},
    sectionChildren: null,
    partFields: [],
    numbering: null,
    canonicalChildren: null,
    fields: [
      'metadata',
      'title',
      'brand',
      'settings',
      'style',
      'deliveries',
      'data',
      'size',
      'asOf',
      'print',
      'layout',
      'fit',
      'frame',
      'transition',
      'playback',
      'captions',
      'readingSpeed',
      'limits',
      'directionTypes',
      'directionLayout',
      'defaultEdition',
    ],
  },
  page: {
    printShape: 'paper',
    printTrim: "a page's trim is its paper",
    printTrimSource: 'print',
    children: ['page'],
    definitions: ['conditions', 'editions'],
    settingsDir: ['ltr', 'rtl', 'auto'],
    settings: ['scripts', 'dir', 'lang'],
    metadata: [],
    style: ['logo', 'tokens', 'textStyles', 'motifs', 'fonts', 'css'],
    required: ['page.body'],
    childIds: false,
    childCount: { exact: 1, node: 'page' },
    childForms: null,
    topology: null,
    pageFields: ['body'],
    sectionFields: [],
    sectionFieldRemedies: {},
    sectionChildren: null,
    partFields: [],
    numbering: null,
    canonicalChildren: null,
    fields: [
      'brand',
      'settings',
      'style',
      'deliveries',
      'data',
      'size',
      'asOf',
      'print',
      'limits',
      'directionTypes',
      'directionLayout',
      'defaultEdition',
    ],
  },
  board: {
    printShape: 'none',
    printTrim: 'a board has no printed piece to trim',
    printTrimSource: null,
    children: ['item', 'label', 'boardSection'],
    definitions: ['conditions', 'editions'],
    settingsDir: ['ltr', 'rtl'],
    settings: ['dir'],
    metadata: ['title'],
    style: [],
    required: ['title', 'settings.dir'],
    childIds: true,
    childCount: null,
    childForms: null,
    topology: null,
    pageFields: [],
    sectionFields: [],
    sectionFieldRemedies: {},
    sectionChildren: null,
    partFields: [],
    numbering: null,
    canonicalChildren: ['item', 'label', 'boardSection'],
    fields: ['metadata', 'title', 'brand', 'settings', 'style', 'print', 'limits', 'defaultEdition'],
  },
} as const

export type DocumentKind = keyof typeof DOCUMENT_PROFILES
export const DOCUMENT_KINDS = ['book', 'printed', 'deck', 'page', 'board'] as const
export type DocumentNodeType = (typeof DOCUMENT_PROFILES)[DocumentKind]['children'][number]
export type DocumentDefinition = (typeof DOCUMENT_PROFILES)[DocumentKind]['definitions'][number]
export type DocumentField = (typeof DOCUMENT_PROFILES)[DocumentKind]['fields'][number]

interface ChildForm {
  nodes: readonly string[]
  exact?: number | undefined
  min?: number | undefined
}

export function matchesChildForms(children: readonly { type: string }[], forms: readonly ChildForm[]): boolean {
  return forms.some((form) => {
    if (children.some((node) => !form.nodes.includes(node.type))) return false
    return form.exact === undefined ? form.min !== undefined && children.length >= form.min : children.length === form.exact
  })
}

export function profileRefusal(value: string, kind: DocumentKind, allowed: readonly string[], subject = 'node'): string {
  return `${subject} ${value} is not allowed in a ${kind} document; use one of ${allowed.join(', ')} to clear this refusal`
}

export function requiredFieldRefusal(field: string, kind: DocumentKind): string {
  return `required field ${field} is missing from a ${kind} document; add ${field} to clear this refusal`
}
