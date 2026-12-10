import type { FontReference } from '@segnavia/format'
import type { FontsOptions } from '@segnavia/frame/fonts'
import { type AlertLabels, sanitizeBookCss } from '@segnavia/html'
import { MarkdownEditorFontRegistration } from './markdown-editor-font-registration.ts'
import {
  ENGLISH_MARKDOWN_EDITOR_LABELS,
  type MarkdownEditorLabels,
  type MarkdownEditorLabelsInput,
  markdownEditorLabels,
} from './markdown-editor-labels.ts'
import {
  equalAlertLabels,
  equalFontReferences,
  equalFonts,
  equalLockedFences,
  normalizeAlertLabels,
  normalizeFontReferences,
  normalizeLockedFences,
} from './markdown-editor-options.ts'
import { labelRawInline } from './markdown-raw-inline-indication.ts'
import { RAW_INLINE_ATTRIBUTE } from './markdown-rich-raw-inline.ts'

function stringOption(value: unknown): string {
  return String.call(undefined, value ?? '')
}

export abstract class MarkdownEditorOptionsElement extends HTMLElement {
  protected lockedFenceOptions: Record<string, string> = {}
  protected cssValue = ''
  protected fontOptions: FontsOptions | undefined
  protected fontReferenceOptions: FontReference[] = []
  protected linkOriginOptions: Iterable<string> | undefined
  protected alertLabelOptions: Partial<AlertLabels> | undefined
  protected words = ENGLISH_MARKDOWN_EDITOR_LABELS
  protected readonly fontRegistration = new MarkdownEditorFontRegistration(this)

  protected abstract get optionMode(): 'rich' | 'source'
  protected abstract get optionRichMount(): HTMLElement
  protected abstract get optionRichStyle(): HTMLStyleElement
  protected abstract resetRich(): void

  get lockedFences(): Record<string, string> {
    return this.lockedFenceOptions
  }

  set lockedFences(value: Record<string, string>) {
    const next = normalizeLockedFences(value)
    if (equalLockedFences(this.lockedFenceOptions, next)) return
    this.lockedFenceOptions = next
    if (this.optionMode === 'rich') this.resetRich()
  }

  get css(): string {
    return this.cssValue
  }

  set css(value: string | undefined) {
    const next = stringOption(value)
    if (next === this.cssValue) return
    this.cssValue = next
    this.optionRichStyle.textContent = sanitizeBookCss(next).css
    for (const page of this.optionRichMount.querySelectorAll<HTMLElement & { css: string }>('segnavia-page')) page.css = next
  }

  get fonts(): FontsOptions | undefined {
    return this.fontOptions
  }

  set fonts(value: FontsOptions | undefined) {
    if (equalFonts(this.fontOptions, value)) return
    this.fontOptions = value
    this.fontRegistration.load(this.fontReferenceOptions, this.fontOptions)
    if (this.optionMode === 'rich') this.resetRich()
  }

  get fontReferences(): FontReference[] {
    return this.fontReferenceOptions
  }

  set fontReferences(value: FontReference[]) {
    const next = normalizeFontReferences(value)
    if (equalFontReferences(this.fontReferenceOptions, next)) return
    this.fontReferenceOptions = next
    this.fontRegistration.load(this.fontReferenceOptions, this.fontOptions)
    if (this.optionMode === 'rich') this.resetRich()
  }

  get linkOrigins(): Iterable<string> | undefined {
    return this.linkOriginOptions
  }

  set linkOrigins(value: Iterable<string> | undefined) {
    this.linkOriginOptions = value
  }

  get alertLabels(): Partial<AlertLabels> | undefined {
    return this.alertLabelOptions
  }

  set alertLabels(value: Partial<AlertLabels> | undefined) {
    const next = normalizeAlertLabels(value)
    if (equalAlertLabels(this.alertLabelOptions, next)) return
    this.alertLabelOptions = next
    if (this.optionMode === 'rich') this.resetRich()
  }

  get labels(): MarkdownEditorLabels {
    return this.words
  }

  set labels(value: MarkdownEditorLabelsInput | undefined) {
    this.words = markdownEditorLabels(value ?? {})
    for (const atom of this.optionRichMount.querySelectorAll<HTMLElement>(`[${RAW_INLINE_ATTRIBUTE}]`)) labelRawInline(atom, this.words)
  }

  get unstyled(): boolean {
    return this.hasAttribute('unstyled')
  }

  set unstyled(value: boolean) {
    this.toggleAttribute('unstyled', value)
  }
}
