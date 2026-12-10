import { type FontReference, persistedFontManifestWithReferences } from '@segnavia/format'
import { createPageElement, HEADLESS_ELEMENTS, SegnaviaPage } from '@segnavia/frame'
import type { FontsOptions } from '@segnavia/frame/fonts'
import { safeMarkdownUrl } from '@segnavia/html'
import { type AnyExtension, Editor, type JSONContent, type Node as TiptapNode } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import type { MarkdownEditorLabels } from './markdown-editor-labels.ts'
import { labelRawInline, type RawInlineIndicator, selectedRawInlineAtom } from './markdown-raw-inline-indication.ts'
import { type RichEditorState, richEditorState, richKeyboard } from './markdown-rich-commands.ts'
import { richExtensions } from './markdown-rich-extensions.ts'
import { richJsonAttrs } from './markdown-rich-json.ts'
import { LOCKED_BLOCK_NAME, LockedBlock } from './markdown-rich-locked.ts'
import {
  RAW_INLINE_ATTRIBUTE,
  RAW_INLINE_DISPLAY_ATTRIBUTE,
  RAW_INLINE_NAME,
  RAW_INLINE_SOURCE_ATTRIBUTE,
  RawInline,
} from './markdown-rich-raw-inline.ts'

if (!customElements.get(HEADLESS_ELEMENTS.page)) customElements.define(HEADLESS_ELEMENTS.page, SegnaviaPage)

interface LockedViewOptions {
  alertLabels?: Record<string, string> | undefined
  css: () => string
  fontReferences: FontReference[]
  fonts?: FontsOptions | undefined
}

function lockedView(options: () => LockedViewOptions): TiptapNode {
  return LockedBlock.extend({
    addNodeView() {
      return ({ node }) => {
        const dom = document.createElement('div')
        dom.part.add('locked-block')
        dom.dir = 'auto'
        dom.contentEditable = 'false'
        const attrs = richJsonAttrs(node.attrs)
        const label = typeof attrs.label === 'string' ? attrs.label : null
        if (label) {
          dom.setAttribute('data-locked-label', label)
          const text = document.createElement('span')
          text.dir = 'auto'
          text.textContent = label
          dom.append(text)
        } else {
          const page = createPageElement()
          const current = options()
          page.css = current.css()
          page.fonts = current.fonts
          page.alertLabels = current.alertLabels
          const fontManifest = persistedFontManifestWithReferences(undefined, current.fontReferences)
          page.page = {
            type: 'document',
            kind: 'page',
            settings: { scripts: 'refuse' },
            style: { fonts: fontManifest },
            children: [{ type: 'page', body: { markdown: attrs.source ?? '' } }],
          }
          dom.append(page)
        }
        return { dom }
      }
    },
  })
}

function rawInlineView(options: () => RichAdapterOptions): TiptapNode {
  return RawInline.extend({
    addNodeView() {
      return ({ node }) => {
        const dom = document.createElement('span')
        dom.part.add('raw-inline')
        dom.setAttribute(RAW_INLINE_ATTRIBUTE, '')
        const attrs = richJsonAttrs(node.attrs)
        dom.setAttribute(RAW_INLINE_SOURCE_ATTRIBUTE, attrs.source ?? '')
        dom.setAttribute(RAW_INLINE_DISPLAY_ATTRIBUTE, attrs.display ?? '')
        dom.dir = 'auto'
        dom.contentEditable = 'false'
        dom.textContent = attrs.display ?? ''
        labelRawInline(dom, options().labels())
        dom.addEventListener('pointerenter', () => {
          options().indicator.pointerEnter(dom)
        })
        dom.addEventListener('pointerleave', () => {
          options().indicator.pointerLeave(dom)
        })
        return {
          dom,
          destroy: () => {
            options().indicator.pointerLeave(dom)
          },
        }
      }
    },
  })
}

function extensions(options: () => RichAdapterOptions, keyboard: Parameters<typeof richKeyboard>[0]): AnyExtension[] {
  return [
    ...richExtensions().map((extension) => {
      if (extension.name === LOCKED_BLOCK_NAME) return lockedView(options)
      return extension.name === RAW_INLINE_NAME ? rawInlineView(options) : extension
    }),
    richKeyboard(keyboard),
  ]
}

function pastedHtml(html: string, linkOrigins: Iterable<string> | undefined): string {
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  for (const link of parsed.querySelectorAll('a[href]')) {
    if (safeMarkdownUrl('href', link.getAttribute('href') ?? '', linkOrigins)) continue
    link.replaceWith(...link.childNodes)
  }
  for (const image of parsed.querySelectorAll('img[src]')) if (!safeMarkdownUrl('src', image.getAttribute('src') ?? '')) image.remove()
  for (const active of parsed.querySelectorAll('script,style,iframe,object,embed')) active.remove()
  return parsed.body.innerHTML
}

export type RichAdapterOptions = LockedViewOptions & {
  content: JSONContent[]
  editLocked: () => boolean
  linkOrigins: () => Iterable<string> | undefined
  linkRequest: (href: string | null) => void
  labels: () => MarkdownEditorLabels
  mount: HTMLElement
  indicator: RawInlineIndicator
  change: (content: readonly ProseMirrorNode[]) => void
  save: () => void
  state: (state: RichEditorState) => void
  toggleMode: () => boolean
}

export function mountRichEditor(options: RichAdapterOptions): Editor {
  const current = () => options
  const editor = new Editor({
    element: options.mount,
    injectCSS: false,
    extensions: extensions(current, options),
    content: { type: 'doc', content: options.content },
    editorProps: {
      attributes: { 'aria-label': 'Markdown body' },
      handleDOMEvents: {
        click: (_view, event) => {
          if (event.target instanceof Element && event.target.closest('a')) event.preventDefault()
          return false
        },
      },
      transformPastedHTML: (html) => pastedHtml(html, options.linkOrigins()),
    },
    onUpdate: ({ editor: instance }) => {
      options.change(Array.from(instance.state.doc.content.content))
    },
    onTransaction: ({ editor: instance }) => {
      options.state(richEditorState(instance))
      options.indicator.selectionSelect(selectedRawInlineAtom(instance))
    },
    onSelectionUpdate: ({ editor: instance }) => {
      options.state(richEditorState(instance))
      options.indicator.selectionSelect(selectedRawInlineAtom(instance))
    },
    onBlur: () => {
      options.indicator.end()
    },
  })
  options.state(richEditorState(editor))
  return editor
}
