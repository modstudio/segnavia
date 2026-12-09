export const CHECK_PART_STEPS = {
  code: ['structural', 'strict-ratchet', 'biome', 'typecheck', 'lint', 'strict types', 'unit tests'],
  package: ['package shape', 'release plan', 'release dry run'],
} as const

export type CheckPart = keyof typeof CHECK_PART_STEPS

export type ParsedCheckPart = { ok: true; part: CheckPart | null } | { ok: false; message: string }

const KNOWN_PARTS: readonly CheckPart[] = ['code', 'package']

export function parseCheckPart(args: readonly string[]): ParsedCheckPart {
  const index = args.indexOf('--part')
  if (index === -1) return { ok: true, part: null }
  const value = args[index + 1]
  if (value === 'code' || value === 'package') return { ok: true, part: value }
  const received = value ? `'${value}'` : 'no value'
  return { ok: false, message: `Unknown check part ${received}; known parts: ${KNOWN_PARTS.join(', ')}.` }
}

export function selectCheckParts(part: CheckPart | null, changed: boolean, packageChecks: boolean): CheckPart[] {
  const requested = part ? [part] : KNOWN_PARTS
  return requested.filter((candidate) => candidate !== 'package' || !changed || packageChecks)
}

export function passedStep(name: string, detail: string): true {
  console.log(`✓ ${name} (${detail})`)
  return true
}
