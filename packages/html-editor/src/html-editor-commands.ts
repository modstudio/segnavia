import {
  HTML_PROFILE_DIRECTIONS,
  type HtmlProfile,
  type HtmlProfileAlignment,
  type HtmlProfileHeadingLevel,
} from '@segnavia/html'
import type { Editor } from '@tiptap/core'
import { htmlEditorBlockTypes } from './html-editor-extensions.ts'
import { HTML_EDITOR_COMMANDS, type HtmlEditorCommand, type HtmlEditorCommands } from './html-editor-policy.ts'

function currentBlockType(editor: Editor, profile: HtmlProfile): string | undefined {
  return htmlEditorBlockTypes(profile).find((name) => editor.isActive(name))
}

function updateCurrentBlock(editor: Editor, profile: HtmlProfile, attributes: Record<string, unknown>): boolean {
  const type = currentBlockType(editor, profile)
  return type ? editor.chain().focus().updateAttributes(type, attributes).run() : false
}

function argument(args: Record<string, unknown> | undefined, name: string): unknown {
  return args === undefined ? undefined : Reflect.get(args, name)
}

function stringArgument(args: Record<string, unknown> | undefined, name: string): string | undefined {
  const value = argument(args, name)
  return typeof value === 'string' ? value : undefined
}

function headingLevel(args: Record<string, unknown> | undefined): HtmlProfileHeadingLevel | undefined {
  const value = argument(args, 'level')
  if (value === undefined) return undefined
  const level = Number(value)
  return isHeadingLevel(level) ? level : undefined
}

function isHeadingLevel(value: number): value is HtmlProfileHeadingLevel {
  return Number.isInteger(value) && value >= 1 && value <= 6
}

function alignment(profile: HtmlProfile, args: Record<string, unknown> | undefined): HtmlProfileAlignment | undefined {
  const value = stringArgument(args, 'value')
  return profile.align?.find((candidate) => candidate === value)
}

function direction(args: Record<string, unknown> | undefined): (typeof HTML_PROFILE_DIRECTIONS)[number] | undefined {
  const value = stringArgument(args, 'value')
  return HTML_PROFILE_DIRECTIONS.find((candidate) => candidate === value)
}

interface HtmlEditorCommandDefinition {
  profileField: (profile: HtmlProfile, args?: Record<string, unknown>) => string | undefined
  admitted: (profile: HtmlProfile, args?: Record<string, unknown>) => boolean
  run: (editor: Editor, profile: HtmlProfile, args?: Record<string, unknown>) => boolean
  active: (editor: Editor, profile: HtmlProfile) => boolean
  canRun: (editor: Editor, profile: HtmlProfile) => boolean
}

function markDefinition(
  mark: 'bold' | 'italic' | 'underline',
  toggle: (editor: Editor) => boolean,
  canToggle: (editor: Editor) => boolean,
): HtmlEditorCommandDefinition {
  return {
    profileField: () => `marks.${mark}`,
    admitted: (profile) => profile.marks.includes(mark),
    run: toggle,
    active: (editor) => editor.isActive(mark),
    canRun: canToggle,
  }
}

function linkAdmitted(profile: HtmlProfile, args?: Record<string, unknown>): boolean {
  if (!profile.marks.includes('link') || !profile.links) return false
  if (args === undefined) return true
  try {
    const href = stringArgument(args, 'href')
    if (href === undefined) return false
    const scheme = new URL(href).protocol.replace(/:$/, '')
    return profile.links.schemes.some((candidate) => candidate === scheme)
  } catch {
    return false
  }
}

const COMMAND_DEFINITIONS = {
  bold: markDefinition(
    'bold',
    (editor) => editor.chain().focus().toggleBold().run(),
    (editor) => editor.can().toggleBold(),
  ),
  italic: markDefinition(
    'italic',
    (editor) => editor.chain().focus().toggleItalic().run(),
    (editor) => editor.can().toggleItalic(),
  ),
  underline: markDefinition(
    'underline',
    (editor) => editor.chain().focus().toggleUnderline().run(),
    (editor) => editor.can().toggleUnderline(),
  ),
  link: {
    profileField: (profile) => (profile.marks.includes('link') ? 'links.schemes' : 'marks.link'),
    admitted: linkAdmitted,
    run: (editor, _profile, args) =>
      editor
        .chain()
        .focus()
        .extendMarkRange('link')
        .setLink({ href: stringArgument(args, 'href') ?? '' })
        .run(),
    active: (editor) => editor.isActive('link'),
    canRun: (editor, profile) => editor.can().setLink({ href: `${profile.links?.schemes[0] ?? 'https'}://example.invalid` }),
  },
  heading: {
    profileField: () => 'blocks.h',
    admitted: (profile, args) => {
      const level = headingLevel(args)
      return argument(args, 'level') === undefined
        ? profile.blocks.h !== undefined
        : level !== undefined && profile.blocks.h?.includes(level) === true
    },
    run: (editor, profile, args) =>
      editor
        .chain()
        .focus()
        .toggleHeading({ level: headingLevel(args) ?? profile.blocks.h?.[0] ?? 1 })
        .run(),
    active: (editor) => editor.isActive('heading'),
    canRun: (editor, profile) => editor.can().toggleHeading({ level: profile.blocks.h?.[0] ?? 1 }),
  },
  'bullet-list': {
    profileField: () => 'blocks.ul',
    admitted: (profile) => profile.blocks.ul === true,
    run: (editor) => editor.chain().focus().toggleBulletList().run(),
    active: (editor) => editor.isActive('bulletList'),
    canRun: (editor) => editor.can().toggleBulletList(),
  },
  'ordered-list': {
    profileField: () => 'blocks.ol',
    admitted: (profile) => profile.blocks.ol !== undefined,
    run: (editor) => editor.chain().focus().toggleOrderedList().run(),
    active: (editor) => editor.isActive('orderedList'),
    canRun: (editor) => editor.can().toggleOrderedList(),
  },
  align: {
    profileField: () => 'align',
    admitted: (profile, args) => (args === undefined ? profile.align !== undefined : alignment(profile, args) !== undefined),
    run: (editor, profile, args) => updateCurrentBlock(editor, profile, { textAlign: alignment(profile, args) ?? '' }),
    active: (editor, profile) => {
      const block = currentBlockType(editor, profile)
      if (block === undefined) return false
      const { textAlign } = editor.getAttributes(block)
      return Boolean(textAlign)
    },
    canRun: (editor, profile) => currentBlockType(editor, profile) !== undefined,
  },
  direction: {
    profileField: () => 'direction',
    admitted: (profile, args) =>
      args === undefined ? profile.direction === true : profile.direction === true && direction(args) !== undefined,
    run: (editor, profile, args) => updateCurrentBlock(editor, profile, { dir: direction(args) ?? 'auto' }),
    active: (editor, profile) => {
      const block = currentBlockType(editor, profile)
      if (block === undefined) return false
      const { dir } = editor.getAttributes(block)
      return (dir ?? 'auto') !== 'auto'
    },
    canRun: (editor, profile) => currentBlockType(editor, profile) !== undefined,
  },
  undo: {
    profileField: () => undefined,
    admitted: () => true,
    run: (editor) => editor.chain().focus().undo().run(),
    active: () => false,
    canRun: (editor) => editor.can().undo(),
  },
  redo: {
    profileField: () => undefined,
    admitted: () => true,
    run: (editor) => editor.chain().focus().redo().run(),
    active: () => false,
    canRun: (editor) => editor.can().redo(),
  },
} satisfies Record<HtmlEditorCommand, HtmlEditorCommandDefinition>

export function commandAdmitted(profile: HtmlProfile, command: HtmlEditorCommand, args?: Record<string, unknown>): boolean {
  return COMMAND_DEFINITIONS[command].admitted(profile, args)
}

export function commandRefusal(profile: HtmlProfile, command: HtmlEditorCommand, args?: Record<string, unknown>): Error | undefined {
  const actionArgs = args ?? {}
  const definition = COMMAND_DEFINITIONS[command]
  if (definition.admitted(profile, actionArgs)) return undefined
  const field = definition.profileField(profile, actionArgs)
  if (!field) return undefined
  return new Error(
    `HTML editor command ${JSON.stringify(command)} is outside the profile; admit it with profile.${field} to clear this refusal.`,
  )
}

export function runHtmlEditorCommand(
  editor: Editor,
  profile: HtmlProfile,
  command: HtmlEditorCommand,
  args?: Record<string, unknown>,
): boolean {
  return COMMAND_DEFINITIONS[command].run(editor, profile, args)
}

export function htmlEditorCommands(editor: Editor | null, profile: HtmlProfile): HtmlEditorCommands {
  const state = (command: HtmlEditorCommand) => ({
    active: editor === null ? false : COMMAND_DEFINITIONS[command].active(editor, profile),
    enabled: Boolean(editor && commandAdmitted(profile, command) && COMMAND_DEFINITIONS[command].canRun(editor, profile)),
  })
  const commands: Partial<HtmlEditorCommands> = Object.fromEntries(HTML_EDITOR_COMMANDS.map((command) => [command, state(command)]))
  if (!hasEveryCommand(commands)) throw new Error('Could not build every HTML editor command state.')
  return commands
}

function hasEveryCommand(commands: Partial<HtmlEditorCommands>): commands is HtmlEditorCommands {
  return HTML_EDITOR_COMMANDS.every((command) => commands[command] !== undefined)
}
