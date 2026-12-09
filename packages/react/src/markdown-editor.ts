import '@segnavia/markdown-editor'
import {
  MARKDOWN_EDITOR_PROPERTIES,
  type MarkdownEditorMode,
  type MarkdownEditorStateDetail,
  type MarkdownTitleSource,
  type RawInlineIndicationDetail,
  type SegnaviaMarkdownEditor,
} from '@segnavia/markdown-editor'
import { type ElementDescriptor, invertEvents, type PropsFor } from './elements.ts'
import { createComponent } from './index.ts'
import type { CustomEventProp, ElementProps } from './props.ts'

export interface MarkdownEditorProps extends Omit<ElementProps<HTMLElement>, 'title'> {
  markdown?: string
  mode?: MarkdownEditorMode
  title?: string | null
  titleSource?: MarkdownTitleSource
  dir?: string
  lang?: string
  unstyled?: boolean
  lockedFences?: Record<string, string>
  css?: string
  fonts?: SegnaviaMarkdownEditor['fonts']
  fontReferences?: SegnaviaMarkdownEditor['fontReferences']
  linkOrigins?: SegnaviaMarkdownEditor['linkOrigins']
  alertLabels?: SegnaviaMarkdownEditor['alertLabels']
  labels?: SegnaviaMarkdownEditor['labels']
  onSegnaviaMarkdownChange?: CustomEventProp<{ markdown: string }>
  onSegnaviaTitleChange?: CustomEventProp<{ title: string }>
  onSegnaviaModeChange?: CustomEventProp<{ mode: MarkdownEditorMode }>
  onSegnaviaSave?: CustomEventProp
  onSegnaviaEditorState?: CustomEventProp<MarkdownEditorStateDetail>
  onSegnaviaLinkRequest?: CustomEventProp<{ href: string | null }>
  onSegnaviaRawInlineIndicate?: CustomEventProp<RawInlineIndicationDetail | null>
}

const markdownEditor: ElementDescriptor<SegnaviaMarkdownEditor, MarkdownEditorProps, 'segnavia-markdown-editor'> = {
  ...MARKDOWN_EDITOR_PROPERTIES,
  events: invertEvents({
    'segnavia-markdown-change': 'onSegnaviaMarkdownChange',
    'segnavia-title-change': 'onSegnaviaTitleChange',
    'segnavia-mode-change': 'onSegnaviaModeChange',
    'segnavia-save': 'onSegnaviaSave',
    'segnavia-editor-state': 'onSegnaviaEditorState',
    'segnavia-link-request': 'onSegnaviaLinkRequest',
    'segnavia-raw-inline-indicate': 'onSegnaviaRawInlineIndicate',
  } satisfies Record<(typeof MARKDOWN_EDITOR_PROPERTIES.events)[number], Extract<keyof MarkdownEditorProps, `on${string}`>>),
}

export const MarkdownEditor = createComponent(markdownEditor)

export interface SegnaviaMarkdownEditorIntrinsicElements {
  'segnavia-markdown-editor': PropsFor<typeof markdownEditor>
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements extends SegnaviaMarkdownEditorIntrinsicElements {}
  }
}
