import { expect, test } from 'bun:test'
import {
  correctedWindowSpacer,
  followingWindowContent,
  placeWindowDestination,
  windowContentTop,
  windowSpacerOffset,
  windowSpacerProperties,
} from './composer-window-placement.ts'

test('a window keeps its first block at its galley offset', () => {
  expect(correctedWindowSpacer(24, 30, 30)).toBe(24)
})

test('a window spacer accounts for a collapsed descendant margin', () => {
  expect(correctedWindowSpacer(24, 30, 46)).toBe(8)
  expect(correctedWindowSpacer(16, 16, 32.01)).toBeCloseTo(-0.01)
})

test('a window can pull its first block up to its galley content', () => {
  expect(correctedWindowSpacer(0, 6, 24)).toBe(-18)
})

test('a window spacer carries a signed offset in padding or margin', () => {
  expect(windowSpacerProperties(18)).toEqual({ paddingBlockStart: 18, marginBlockEnd: 0 })
  expect(windowSpacerProperties(0)).toEqual({ paddingBlockStart: 0, marginBlockEnd: 0 })
  expect(windowSpacerProperties(-18)).toEqual({ paddingBlockStart: 0, marginBlockEnd: -18 })
})

test('a window spacer round trips its signed offset', () => {
  for (const offset of [18, 0, -18]) {
    const properties = windowSpacerProperties(offset)
    expect(windowSpacerOffset(properties.paddingBlockStart, properties.marginBlockEnd)).toBe(offset)
  }
})

test('window content top is measured from the flow origin', () => {
  expect(windowContentTop(42, 24)).toBe(18)
})

test('a boundary opens at the next content block', () => {
  expect(followingWindowContent(['content', 'boundary', 'ignored', 'boundary', 'ignored', 'content'], 1)).toBe(5)
})

test('a trailing boundary has no content anchor', () => {
  expect(followingWindowContent(['content', 'boundary', 'ignored'], 1)).toBeUndefined()
})

test('an opening window carries its flow id on a zero-size destination at the window top', () => {
  const attributes = new Map([['id', 'opening']])
  const marker = { id: '', attributes: new Map<string, string>(), style: { cssText: '' } }
  const children: unknown[] = []
  const clone = {
    getAttribute: (name: string) => attributes.get(name) ?? null,
    removeAttribute: (name: string) => attributes.delete(name),
    prepend: (child: unknown) => children.unshift(child),
  }
  const document = {
    createElement: () => ({
      ...marker,
      setAttribute(name: string, value: string) {
        this.attributes.set(name, value)
      },
    }),
  }
  placeWindowDestination(clone as unknown as Element, true, 24, document as unknown as Document)
  expect(attributes.has('id')).toBeFalse()
  expect(children[0]).toMatchObject({
    id: 'opening',
    attributes: new Map([['aria-hidden', 'true']]),
    style: { cssText: 'position:absolute;inset-block-start:24px;inline-size:0;block-size:0' },
  })
})
