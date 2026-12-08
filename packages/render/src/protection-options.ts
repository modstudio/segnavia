import { z } from 'zod'
import { RenderRefusedError } from './errors.ts'
import { refuseUnknownNestedRenderOptions, renderOptionError } from './render-option-errors.ts'
import type { RenderCall } from './renderer.ts'

export interface PdfPermissions {
  print?: 'none' | 'low' | 'high'
  copy?: boolean
  modify?: boolean
  annotate?: boolean
  fillForms?: boolean
  assemble?: boolean
}

export interface Protection {
  ownerPassword?: string
  openPassword?: string
  permissions?: PdfPermissions
}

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
type BooleanPermission = Exclude<keyof PdfPermissions, 'print'>
type PermissionRule = { argument: string; defaultValue: PdfPermissions[keyof PdfPermissions]; enabledValue: string; disabledValue: string }
type PdfRenderCall = Extract<RenderCall, 'bookPdf' | 'pagePdf' | 'pagesPdf' | 'deckPdf' | 'stampPdf'>

function entries<T extends object>(value: T): { [Key in keyof T]: [Key, T[Key]] }[keyof T][] {
  return Object.entries(value) as { [Key in keyof T]: [Key, T[Key]] }[keyof T][]
}

function object(value: unknown, field: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new RenderRefusedError(`The ${field} field needs an object; pass an object, or omit ${field} to clear this refusal.`)
  }
  return value as Record<string, unknown>
}

function password(value: unknown, field: 'ownerPassword' | 'openPassword'): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'string' || value.length === 0) {
    throw new RenderRefusedError(
      `The protection.${field} field needs a non-empty string; pass a non-empty password, or omit protection.${field} to clear this refusal.`,
    )
  }
  if (value.startsWith('-')) {
    throw new RenderRefusedError(`The protection.${field} field is not safe for qpdf; a password may not begin with '-' to clear this refusal.`)
  }
  if (value.includes('\0')) {
    throw new RenderRefusedError(`The protection.${field} field contains U+0000; remove U+0000 from the password to clear this refusal.`)
  }
  for (let index = 0; index < value.length; index += 1) {
    const unit = value.charCodeAt(index)
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = value.charCodeAt(index + 1)
      if (next >= 0xdc00 && next <= 0xdfff) index += 1
      else throw new RenderRefusedError(`The protection.${field} field contains an unpaired surrogate; remove the unpaired surrogate to clear this refusal.`)
    } else if (unit >= 0xdc00 && unit <= 0xdfff) {
      throw new RenderRefusedError(`The protection.${field} field contains an unpaired surrogate; remove the unpaired surrogate to clear this refusal.`)
    }
  }
  return value
}

function permissions(value: unknown, call: PdfRenderCall): PdfPermissions | undefined {
  if (value === undefined) return undefined
  const input = object(value, 'protection.permissions')
  refuseUnknownNestedRenderOptions(call, input, PERMISSION_OPTION_KEYS, ['protection', 'permissions'])
  if (input.print !== undefined && input.print !== 'none' && input.print !== 'low' && input.print !== 'high') {
    throw new RenderRefusedError(
      "The protection.permissions.print field needs 'none', 'low', or 'high'; pass one of those values, or omit protection.permissions.print for high-quality printing to clear this refusal.",
    )
  }
  const parsed: PdfPermissions = {}
  if (input.print !== undefined) parsed.print = input.print
  for (const field of Object.keys(PERMISSION_TABLE).filter((field): field is BooleanPermission => field !== 'print')) {
    if (input[field] !== undefined && typeof input[field] !== 'boolean') {
      throw new RenderRefusedError(
        `The protection.permissions.${field} field needs a boolean; pass true or false, or omit protection.permissions.${field} for false to clear this refusal.`,
      )
    }
    if (typeof input[field] === 'boolean') parsed[field] = input[field]
  }
  return parsed
}

export function permissionArguments(permissions: PdfPermissions = {}): string[] {
  return entries(PERMISSION_TABLE).map(([field, rule]) => {
    const value = permissions[field] ?? rule.defaultValue
    const argumentValue = field === 'print' ? (value === 'high' ? 'full' : value) : value ? rule.enabledValue : rule.disabledValue
    return `--${rule.argument}=${argumentValue}`
  })
}

function validatedProtection(value: unknown, call: PdfRenderCall): Protection | undefined {
  if (value === undefined) return undefined
  const input = object(value, 'protection')
  refuseUnknownNestedRenderOptions(call, input, PROTECTION_OPTION_KEYS, ['protection'])
  return {
    ...(input.ownerPassword === undefined ? {} : { ownerPassword: password(input.ownerPassword, 'ownerPassword') }),
    ...(input.openPassword === undefined ? {} : { openPassword: password(input.openPassword, 'openPassword') }),
    ...(input.permissions === undefined ? {} : { permissions: permissions(input.permissions, call) }),
  }
}

export function protectionSchema(call: PdfRenderCall): z.ZodType<Protection> {
  const permissionsShape = z.strictObject(
    {
      print: z.unknown().optional(),
      copy: z.unknown().optional(),
      modify: z.unknown().optional(),
      annotate: z.unknown().optional(),
      fillForms: z.unknown().optional(),
      assemble: z.unknown().optional(),
    },
    {
      error: (issue) =>
        issue.code === 'invalid_type'
          ? 'The protection.permissions field needs an object; pass an object, or omit protection.permissions to clear this refusal.'
          : renderOptionError(call, ['protection'])(issue),
    },
  )
  return z
    .strictObject(
      { ownerPassword: z.unknown().optional(), openPassword: z.unknown().optional(), permissions: permissionsShape.optional() },
      {
        error: (issue) =>
          issue.code === 'invalid_type'
            ? 'The protection field needs an object; pass an object, or omit protection to clear this refusal.'
            : renderOptionError(call, ['protection'])(issue),
      },
    )
    .superRefine((value, ctx) => {
      try {
        validatedProtection(value, call)
      } catch (error) {
        ctx.addIssue({ code: 'custom', message: error instanceof Error ? error.message : String(error) })
      }
    }) as z.ZodType<Protection>
}

export const Protection = protectionSchema('pagePdf')

export function parseProtection(value: unknown, call: PdfRenderCall): Protection | undefined {
  if (value === undefined) return undefined
  const result = protectionSchema(call).safeParse(value)
  if (!result.success)
    throw new RenderRefusedError(result.error.issues[0]?.message ?? 'The protection field is invalid; omit protection to clear this refusal.')
  return result.data
}

export function parsePdfOptions<T extends PdfOptions>(options: T, call: PdfRenderCall): T {
  return { ...options, protection: parseProtection(options.protection, call) }
}
