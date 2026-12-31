import { expect, test } from 'bun:test'
import { inkShift, lineInkShift, printedText, stretchKeyword } from './bridge-path-ink.ts'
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

test('measures transformed path text with the computed caps variant', () => {
  const context = {
    font: '',
    fontVariantCaps: 'normal',
    measureText(text: string) {
      expect(text).toBe('Ari')
      expect(this.fontVariantCaps).toBe('small-caps')
      return { actualBoundingBoxAscent: 750, actualBoundingBoxDescent: 250 }
    },
  }
  const line = {
    textContent: 'ari',
    closest: () => null,
    ownerDocument: { createElement: () => ({ getContext: () => context }) },
  }
  const previous = globalThis.getComputedStyle
  Reflect.set(globalThis, 'getComputedStyle', () => ({
    fontStyle: 'normal',
    fontWeight: '400',
    fontFamily: 'serif',
    getPropertyValue: () => '100%',
    textTransform: 'capitalize',
    fontVariantCaps: 'small-caps',
  }))
  try {
    expect(Reflect.apply(lineInkShift, undefined, [line])).toBe(-0.25)
  } finally {
    Reflect.set(globalThis, 'getComputedStyle', previous)
  }
})

test('a document that marks only ink centring needs the bridge', () => {
  expect(documentNeedsSlotFit('<textPath data-path-align="ink-center">Ari</textPath>')).toBe(true)
  expect(documentNeedsSlotFit("<text data-path-align='ink-center'></text>")).toBe(true)
  expect(documentNeedsSlotFit('<text data-path-align="center"></text>')).toBe(false)
  // A printed document holds each page in an escaped srcdoc.
  expect(documentNeedsSlotFit('<iframe srcdoc="&lt;textPath data-path-align=&quot;ink-center&quot;&gt;"></iframe>')).toBe(true)
  expect(documentNeedsSlotFit('<TEXTPATH\nDATA-PATH-ALIGN = INK-CENTER>Ari</TEXTPATH>')).toBe(true)
  expect(documentNeedsSlotFit("<text x-data-path-align='ink-center' data-path-align='ink-centered'></text>")).toBe(false)
  expect(documentNeedsSlotFit("<text x-data-path-align='ink-center' data-path-align=&#39;ink-center&#39;></text>")).toBe(true)
})
