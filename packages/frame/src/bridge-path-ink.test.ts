import { expect, test } from 'bun:test'
import { inkShift, printedText, stretchKeyword } from './bridge-path-ink.ts'
import { documentNeedsSlotFit } from './document-slot-fit.ts'

test('the shift moves the middle of the ink onto the path', () => {
  // Ink mostly above the baseline moves down, which baseline-shift writes as negative.
  expect(inkShift(0.75, 0.25)).toBe(-0.25)
  expect(inkShift(0.25, 0.75)).toBe(0.25)
})

test('a line without measured ink has no shift', () => {
  expect(inkShift(0, 0)).toBeUndefined()
  expect(inkShift(Number.NaN, 0.2)).toBeUndefined()
})

test('a computed stretch becomes the nearest keyword a canvas font takes', () => {
  expect(stretchKeyword('100%')).toBe('normal')
  expect(stretchKeyword('75%')).toBe('condensed')
  expect(stretchKeyword('130%')).toBe('expanded')
  expect(stretchKeyword('')).toBe('normal')
})

test('the measured line is the one printed', () => {
  expect(printedText('  Ari \n Kim ', 'uppercase', undefined)).toBe('ARI KIM')
  expect(printedText('ari kim', 'capitalize', undefined)).toBe('Ari Kim')
  expect(printedText('Ari', 'none', undefined)).toBe('Ari')
})

test('a document that marks only ink centring needs the bridge', () => {
  expect(documentNeedsSlotFit('<textPath data-path-align="ink-center">Ari</textPath>')).toBe(true)
  expect(documentNeedsSlotFit("<text data-path-align='ink-center'></text>")).toBe(true)
  expect(documentNeedsSlotFit('<text data-path-align="center"></text>')).toBe(false)
  // A printed document holds each page in an escaped srcdoc.
  expect(documentNeedsSlotFit('<iframe srcdoc="&lt;textPath data-path-align=&quot;ink-center&quot;&gt;"></iframe>')).toBe(true)
})
