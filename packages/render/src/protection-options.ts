import { z } from 'zod'
import { renderOptionRefusal, unknownFirstRenderObject } from './render-option-errors.ts'
import type { RenderCall } from './renderer.ts'

type PdfRenderCall = Extract<RenderCall, 'bookPdf' | 'pagePdf' | 'pagesPdf' | 'deckPdf' | 'stampPdf'>
type PasswordField = 'ownerPassword' | 'openPassword'

function hasUnpairedSurrogate(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const unit = value.charCodeAt(index)
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = value.charCodeAt(index + 1)
      if (next >= 0xdc00 && next <= 0xdfff) index += 1
      else return true
    } else if (unit >= 0xdc00 && unit <= 0xdfff) return true
  }
  return false
}

function passwordSchema(field: PasswordField) {
  const path = `protection.${field}`
  return z
    .string({ error: `The ${path} field needs a non-empty string; pass a non-empty password, or omit ${path} to clear this refusal.` })
    .min(1, { error: `The ${path} field needs a non-empty string; pass a non-empty password, or omit ${path} to clear this refusal.` })
    .refine((value) => !value.startsWith('-'), {
      error: `The ${path} field is not safe for qpdf; a password may not begin with '-' to clear this refusal.`,
    })
    .refine((value) => !value.includes('\0'), {
      error: `The ${path} field contains U+0000; remove U+0000 from the password to clear this refusal.`,
    })
    .refine((value) => !hasUnpairedSurrogate(value), {
      error: `The ${path} field contains an unpaired surrogate; remove the unpaired surrogate to clear this refusal.`,
    })
}

function permissionBoolean(field: string) {
  return z
    .boolean({
      error: `The protection.permissions.${field} field needs a boolean; pass true or false, or omit protection.permissions.${field} for false to clear this refusal.`,
    })
    .optional()
}

const permissionShape = {
  print: z
    .enum(['none', 'low', 'high'], {
      error:
        "The protection.permissions.print field needs 'none', 'low', or 'high'; pass one of those values, or omit protection.permissions.print for high-quality printing to clear this refusal.",
    })
    .optional(),
  copy: permissionBoolean('copy'),
  modify: permissionBoolean('modify'),
  annotate: permissionBoolean('annotate'),
  fillForms: permissionBoolean('fillForms'),
  assemble: permissionBoolean('assemble'),
}

export function protectionSchema(call: PdfRenderCall) {
  const permissions = unknownFirstRenderObject(
    call,
    ['protection', 'permissions'],
    permissionShape,
    'The protection.permissions field needs an object; pass an object, or omit protection.permissions to clear this refusal.',
  )
  return unknownFirstRenderObject(
    call,
    ['protection'],
    {
      ownerPassword: passwordSchema('ownerPassword').optional(),
      openPassword: passwordSchema('openPassword').optional(),
      permissions: permissions.optional(),
    },
    'The protection field needs an object; pass an object, or omit protection to clear this refusal.',
  )
}

export const Protection = protectionSchema('pagePdf')
export type Protection = z.input<typeof Protection>
export type PdfPermissions = NonNullable<Protection['permissions']>

export interface PdfOptions {
  protection?: Protection
}

export const PROTECTION_OPTION_KEYS = {
  ownerPassword: true,
  openPassword: true,
  permissions: true,
} as const satisfies Record<keyof Protection, true>

const PERMISSION_TABLE = {
  print: { argument: 'print', defaultValue: 'high', enabledValue: 'full', disabledValue: 'none' },
  copy: { argument: 'extract', defaultValue: false, enabledValue: 'y', disabledValue: 'n' },
  modify: { argument: 'modify', defaultValue: false, enabledValue: 'all', disabledValue: 'none' },
  annotate: { argument: 'annotate', defaultValue: false, enabledValue: 'y', disabledValue: 'n' },
  fillForms: { argument: 'form', defaultValue: false, enabledValue: 'y', disabledValue: 'n' },
  assemble: { argument: 'assemble', defaultValue: false, enabledValue: 'y', disabledValue: 'n' },
} as const satisfies Record<keyof PdfPermissions, PermissionRule>
export const PERMISSION_OPTION_KEYS = Object.fromEntries(Object.keys(PERMISSION_TABLE).map((field) => [field, true])) as Record<
  keyof typeof PERMISSION_TABLE,
  true
>
type PermissionRule = { argument: string; defaultValue: PdfPermissions[keyof PdfPermissions]; enabledValue: string; disabledValue: string }

function entries<T extends object>(value: T): { [Key in keyof T]: [Key, T[Key]] }[keyof T][] {
  return Object.entries(value) as { [Key in keyof T]: [Key, T[Key]] }[keyof T][]
}

export function permissionArguments(permissions: PdfPermissions = {}): string[] {
  return entries(PERMISSION_TABLE).map(([field, rule]) => {
    const value = permissions[field] ?? rule.defaultValue
    const argumentValue = field === 'print' ? (value === 'high' ? 'full' : value) : value ? rule.enabledValue : rule.disabledValue
    return `--${rule.argument}=${argumentValue}`
  })
}

export function parseProtection(value: unknown, call: PdfRenderCall): Protection | undefined {
  if (value === undefined) return undefined
  const result = protectionSchema(call).safeParse(value)
  if (!result.success) throw renderOptionRefusal(result.error)
  return result.data
}

export function parsePdfOptions<T extends PdfOptions>(options: T, call: PdfRenderCall): T {
  return { ...options, protection: parseProtection(options.protection, call) }
}
