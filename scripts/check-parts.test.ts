import { describe, expect, test } from 'bun:test'
import { CHECK_PART_STEPS, parseCheckPart, selectCheckParts } from './check-parts.ts'

describe('check part selection', () => {
  test('the part table names every gate step', () => {
    expect(CHECK_PART_STEPS).toEqual({
      code: ['structural', 'strict-ratchet', 'biome', 'typecheck', 'lint', 'strict types', 'unit tests'],
      package: ['package shape', 'release plan', 'release dry run'],
    })
  })

  test('no part selects both parts', () => {
    expect(parseCheckPart(['--changed'])).toEqual({ ok: true, part: null })
    expect(selectCheckParts(null, false, false)).toEqual(['code', 'package'])
  })

  test('a named part selects only that part', () => {
    expect(parseCheckPart(['--part', 'code'])).toEqual({ ok: true, part: 'code' })
    expect(selectCheckParts('code', false, false)).toEqual(['code'])
  })

  test('an unknown part refuses and names the known parts', () => {
    expect(parseCheckPart(['--part', 'other'])).toEqual({
      ok: false,
      message: "Unknown check part 'other'; known parts: code, package.",
    })
  })

  test('changed mode skips package unless the changed selection asks for it', () => {
    expect(selectCheckParts(null, true, false)).toEqual(['code'])
    expect(selectCheckParts('package', true, false)).toEqual([])
    expect(selectCheckParts('package', true, true)).toEqual(['package'])
  })
})
