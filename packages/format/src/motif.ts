import { z } from 'zod'
import type { AsOfDay } from './as-of.ts'
import { closedObject } from './closed-object.ts'
import { TextDirection } from './direction.ts'
import { FontReference, FontReferenceInput } from './fonts.ts'
import { SlotKey } from './slots.ts'

export const MOTIF_ATTRIBUTE = 'data-motif'
export const RECORD_CONTEXT = 'record'
export const LIBRARY_MOTIF_PREFIX = 'segnavia:'
export const LIBRARY_MOTIF_ELEMENT = 'segnavia-motif'
export const motifFieldAttribute = (key: string): string => `${MOTIF_ATTRIBUTE}-${key}`
export const HEAD_TEMPLATE_MOTIF = 'segnavia:head-template'
export const HEAD_TEMPLATE_NAME_ATTRIBUTE = motifFieldAttribute('name')
export const LOGO_MOTIF = 'segnavia:logo'
export const LOGO_VERSION_ATTRIBUTE = motifFieldAttribute('version')

export const headTemplatePlacement = (name: string): Record<string, string> => ({
  [MOTIF_ATTRIBUTE]: HEAD_TEMPLATE_MOTIF,
  [HEAD_TEMPLATE_NAME_ATTRIBUTE]: name,
})

export interface HeadTemplatePlacement {
  start: number
  end: number
  openEnd: number
  tag: string
  name: string
  selfClosing: boolean
  bounded: boolean
}

export function headTemplatePlacements(
  html: string,
  motifAttribute = MOTIF_ATTRIBUTE,
  motif = HEAD_TEMPLATE_MOTIF,
  nameAttribute = HEAD_TEMPLATE_NAME_ATTRIBUTE,
): HeadTemplatePlacement[] {
  const attribute = (markup: string, name: string): string | undefined => {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const match = new RegExp(`\\b${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(markup)
    return match?.[1] ?? match?.[2] ?? match?.[3]
  }
  const placementEnd = (tags: RegExpMatchArray[], index: number, tag: string, openEnd: number): number | undefined => {
    let depth = 1
    for (let cursor = index + 1; cursor < tags.length; cursor += 1) {
      const candidate = tags[cursor]
      if (!candidate || (candidate[1] ?? '').toLowerCase() !== tag.toLowerCase()) continue
      if (candidate[0].startsWith('</')) depth -= 1
      else if (!/\/\s*>$/.test(candidate[0])) depth += 1
      if (depth === 0) return (candidate.index ?? 0) + candidate[0].length
    }
    return openEnd === 0 ? openEnd : undefined
  }
  const tags = [...html.matchAll(/<\/?([a-zA-Z][\w:-]*)([^>]*)>/g)]
  const placements: HeadTemplatePlacement[] = []
  for (let index = 0; index < tags.length; index += 1) {
    const token = tags[index]
    if (!token) continue
    const markup = token[0]
    if (markup.startsWith('</') || attribute(markup, motifAttribute) !== motif) continue
    const start = token.index
    const openEnd = start + markup.length
    const tag = token[1] ?? ''
    const selfClosing = /\/\s*>$/.test(markup)
    const closeEnd = selfClosing ? openEnd : placementEnd(tags, index, tag, openEnd)
    placements.push({
      start,
      end: closeEnd ?? openEnd,
      openEnd,
      tag,
      name: attribute(markup, nameAttribute) ?? '',
      selfClosing,
      bounded: closeEnd !== undefined,
    })
  }
  return placements
}

const uniqueChoices = (field: { choices?: string[] | undefined; default?: string | undefined }, ctx: z.RefinementCtx) => {
  if (field.choices && new Set(field.choices).size !== field.choices.length) {
    ctx.addIssue({ code: 'custom', path: ['choices'], message: 'choices must be unique' })
  }
  if (field.choices && field.default !== undefined && !field.choices.includes(field.default)) {
    ctx.addIssue({ code: 'custom', path: ['default'], message: 'default must be one of the field choices' })
  }
}

const MotifFieldShape = {
  key: SlotKey,
  label: z.string().min(1),
  choices: z.array(z.string()).min(1).optional(),
  default: z.string().optional(),
  required: z.boolean().default(false),
} as const

export const MotifField = closedObject(MotifFieldShape).superRefine(uniqueChoices)
export type MotifField = z.infer<typeof MotifField>
export const MotifFieldInput = closedObject(MotifFieldShape).superRefine(uniqueChoices)
export type MotifFieldInput = z.input<typeof MotifFieldInput>

const MotifVersionShape = {
  lang: z.string().min(1),
  dir: TextDirection.optional(),
  when: z.record(SlotKey, z.string()).optional(),
  html: z.string(),
} as const

export const MotifVersion = closedObject(MotifVersionShape)
export type MotifVersion = z.infer<typeof MotifVersion>
export const MotifVersionInput = closedObject(MotifVersionShape)
export type MotifVersionInput = z.input<typeof MotifVersionInput>

const validateMotif = (motif: { fields: MotifField[]; versions: MotifVersion[] }, ctx: z.RefinementCtx) => {
  const fields = new Map(motif.fields.map((field) => [field.key, field]))
  const fieldCases = new Map<string, number>()
  motif.fields.forEach((field, index) => {
    const normalized = field.key.toLowerCase()
    if (field.key.toLowerCase() === 'lang') {
      ctx.addIssue({ code: 'custom', path: ['fields', index, 'key'], message: 'lang is always present and must not be declared' })
    }
    const previous = fieldCases.get(normalized)
    if (previous !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['fields', index, 'key'],
        message: `field key differs only by case from field ${String(previous + 1)}`,
      })
    } else fieldCases.set(normalized, index)
  })
  const seen = new Map<string, number>()
  motif.versions.forEach((version, index) => {
    for (const [key, value] of Object.entries(version.when ?? {})) {
      const field = fields.get(key)
      if (!field?.choices) {
        ctx.addIssue({ code: 'custom', path: ['versions', index, 'when', key], message: `when key "${key}" must name a choice field` })
      } else if (!field.choices.includes(value)) {
        ctx.addIssue({
          code: 'custom',
          path: ['versions', index, 'when', key],
          message: `when value "${value}" must be one of the choices for "${key}"`,
        })
      }
    }
    const conditions = Object.entries(version.when ?? {}).sort(([left], [right]) => left.localeCompare(right))
    const signature = JSON.stringify([version.lang.toLowerCase(), conditions])
    const previous = seen.get(signature)
    if (previous !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['versions', index],
        message: `version duplicates version ${String(previous + 1)} for the same lang and when values`,
      })
    } else seen.set(signature, index)
  })
}

const MotifShape = {
  key: SlotKey,
  revision: z.string().min(1),
  label: z.string().min(1),
  fields: z.array(MotifField),
  versions: z.array(MotifVersion).min(1),
  fonts: z.array(FontReference).default([]),
} as const

const MotifInputShape = {
  ...MotifShape,
  fields: z.array(MotifFieldInput),
  versions: z.array(MotifVersionInput).min(1),
  fonts: z.array(FontReferenceInput).default([]),
} as const

export const Motif = closedObject(MotifShape).superRefine(validateMotif)
export type Motif = z.infer<typeof Motif>
export const MotifInput = closedObject(MotifInputShape).superRefine(validateMotif)
export type MotifInput = z.input<typeof MotifInput>

export interface MotifPlacement {
  key: string
  revision: string
  lang: string
  fields: Record<string, string>
}

export interface MotifSource {
  motif(key: string, options: { revision?: string | undefined; signal: AbortSignal }): Promise<Motif | undefined>
  data?(placement: MotifPlacement, options: { signal: AbortSignal; day?: AsOfDay | undefined }): Promise<Record<string, unknown>>
}

export type MotifVersionChoice =
  | { ok: true; version: MotifVersion; index: number; lang: string; neutral: boolean }
  | { ok: false; reason: string }

export function isLanguageNeutral(lang: string): boolean {
  return lang.toLowerCase().split('-')[0] === 'zxx'
}

function languageCloseness(requested: string | undefined, version: string): number | undefined {
  const normalizedVersion = version.toLowerCase()
  const normalizedRequested = requested?.toLowerCase()
  if (normalizedVersion === normalizedRequested) return 2
  if (normalizedRequested && normalizedVersion.split('-')[0] === normalizedRequested.split('-')[0]) return 1
  return isLanguageNeutral(version) ? 0 : undefined
}

export function chooseMotifVersion(
  motif: Motif,
  values: { lang?: string | undefined } & Record<string, string | undefined>,
): MotifVersionChoice {
  const suppliedLang = values.lang
  const langs = new Map(motif.versions.map((version) => [version.lang.toLowerCase(), version.lang]))
  const neutralLang = motif.versions.find((version) => isLanguageNeutral(version.lang))?.lang
  const lang = suppliedLang ?? (langs.size === 1 ? langs.values().next().value : undefined)
  if (!lang && !neutralLang) return { ok: false, reason: 'no language was supplied and the motif has more than one language' }
  const requestedLang = lang ?? neutralLang ?? 'zxx'

  const resolved = Object.fromEntries(motif.fields.map((field) => [field.key, values[field.key] ?? field.default]))
  const matches = motif.versions
    .map((version, index) => ({ version, index, closeness: languageCloseness(lang, version.lang) }))
    .filter(
      (match): match is typeof match & { closeness: number } =>
        match.closeness !== undefined && Object.entries(match.version.when ?? {}).every(([key, value]) => resolved[key] === value),
    )
    .map((match) => ({ ...match, specificity: Object.keys(match.version.when ?? {}).length }))

  if (matches.length === 0) return { ok: false, reason: `no version matches language "${requestedLang}" and the supplied field values` }
  matches.sort((left, right) => right.closeness - left.closeness || right.specificity - left.specificity)
  const best = matches[0]
  if (best === undefined) return { ok: false, reason: `no version matches language "${requestedLang}" and the supplied field values` }
  const tied = matches.filter((match) => match.closeness === best.closeness && match.specificity === best.specificity)
  if (tied.length > 1)
    return { ok: false, reason: `versions ${tied.map((match) => match.index + 1).join(', ')} match equally specifically` }
  const neutral = isLanguageNeutral(best.version.lang)
  return { ok: true, version: best.version, index: best.index, lang: neutral ? (suppliedLang ?? 'zxx') : best.version.lang, neutral }
}
