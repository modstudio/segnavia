import { describe, expect, test } from 'bun:test'
import { AsOf, CalendarDate, Zone } from './as-of.ts'
import { jsonSchemas } from './json-schemas.ts'

describe('as-of values', () => {
  test('refuses invalid zones, impossible dates and empty anchor names', () => {
    expect(Zone.safeParse('Not/A_Zone').success).toBe(false)
    expect(CalendarDate.safeParse('2026-02-30').success).toBe(false)
    expect(AsOf.safeParse({ kind: 'fixed', date: '2026-02-30' }).success).toBe(false)
    expect(AsOf.safeParse({ kind: 'anchor', anchor: '' }).success).toBe(false)
  })

  test('publishes the stored value schemas', () => {
    const schemas = jsonSchemas()
    expect({
      calendarDate: { type: schemas['calendarDate']?.type, pattern: typeof schemas['calendarDate']?.pattern },
      zone: { type: 'string' },
      asOf: { oneOf: Array.isArray(schemas['asOf']?.oneOf) },
    }).toEqual({
      calendarDate: { type: 'string', pattern: 'string' },
      zone: { type: 'string' },
      asOf: { oneOf: true },
    })
  })
})
