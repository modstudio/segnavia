export interface MarkdownEditorLabels {
  rawInline: (display: string, source: string) => string
}
export type MarkdownEditorLabelsInput = { [Key in keyof MarkdownEditorLabels]?: MarkdownEditorLabels[Key] | undefined }

export const ENGLISH_MARKDOWN_EDITOR_LABELS: MarkdownEditorLabels = {
  rawInline: (display, source) => `${display}, Markdown source: ${source}`,
}

export function markdownEditorLabels(labels: MarkdownEditorLabelsInput): MarkdownEditorLabels {
  return {
    rawInline: labels.rawInline ?? ENGLISH_MARKDOWN_EDITOR_LABELS.rawInline,
  }
}
