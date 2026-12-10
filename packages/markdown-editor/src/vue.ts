import type { Assert, EventProps } from '@segnavia/frame/vue-types'
import type { DefineComponent } from 'vue'
import type { MARKDOWN_EDITOR_PROPERTIES } from './element-properties.ts'
import type { MarkdownEditorMode, MarkdownEditorStateDetail, SegnaviaMarkdownEditor } from './markdown-editor.ts'
import type { RawInlineIndicationDetail } from './markdown-raw-inline-indication.ts'

export interface MarkdownEditorVueEventDetails {
  'segnavia-markdown-change': { markdown: string }
  'segnavia-title-change': { title: string }
  'segnavia-mode-change': { mode: MarkdownEditorMode }
  'segnavia-save': unknown
  'segnavia-editor-state': MarkdownEditorStateDetail
  'segnavia-link-request': { href: string | null }
  'segnavia-raw-inline-indicate': RawInlineIndicationDetail | null
}

type EventName = (typeof MARKDOWN_EDITOR_PROPERTIES.events)[number]
type MarkdownEditorComponent = Partial<Pick<SegnaviaMarkdownEditor, (typeof MARKDOWN_EDITOR_PROPERTIES.properties)[number]>> &
  EventProps<typeof MARKDOWN_EDITOR_PROPERTIES.events, MarkdownEditorVueEventDetails>
type CheckedComponent<Properties extends true, EventDetails extends true, Events extends true> = Properties &
  EventDetails &
  Events extends true
  ? DefineComponent<MarkdownEditorComponent>
  : never
type MarkdownEditorGlobalComponents = Record<
  typeof MARKDOWN_EDITOR_PROPERTIES.tag,
  CheckedComponent<
    Assert<(typeof MARKDOWN_EDITOR_PROPERTIES.properties)[number] extends keyof SegnaviaMarkdownEditor ? true : false>,
    Assert<EventName extends keyof MarkdownEditorVueEventDetails ? true : false>,
    Assert<keyof MarkdownEditorVueEventDetails extends EventName ? true : false>
  >
>

declare module 'vue' {
  interface GlobalComponents extends MarkdownEditorGlobalComponents {}
}
