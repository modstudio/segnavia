import { redo, undo } from '@codemirror/commands'
import type { EditorView } from '@codemirror/view'
import { MARKDOWN_EDITOR_COMMANDS, type MarkdownEditorCommand, richModeCommandRefusal } from './markdown-editor-policy.ts'

export const MARKDOWN_EDITOR_COMMAND_NAMES = new Set<string>(MARKDOWN_EDITOR_COMMANDS.map(({ name }) => name))

export function elementTitle(value: string | null): string
export function elementTitle(value: string | null): unknown {
  return value
}

export function runSourceCommand(view: EditorView | null, command: MarkdownEditorCommand): boolean {
  if (command === 'undo') return view ? undo(view) : false
  if (command === 'redo') return view ? redo(view) : false
  throw richModeCommandRefusal(command)
}
