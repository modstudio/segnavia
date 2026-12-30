import { expect, test } from 'bun:test'
import { composerScript } from './composer.ts'

test('galley sizing receives font readiness from the measurement callback', () => {
  const script = composerScript('{}')
  const sizing = script.split('\n').find((line) => line.startsWith('var sizeGalleys='))
  expect(sizing).toContain('var sizeGalleys=function(layoutFontsReady){')
  expect(sizing).toContain('fontsReady:layoutFontsReady}')
  const ready = script.indexOf('var layoutFontsReady=false;')
  const measure = script.indexOf('var composeWhenMeasurable=async function()', ready)
  const call = script.indexOf('sizeGalleys(layoutFontsReady);', measure)
  const retry = script.indexOf('layoutFontsReady=true;return composeWhenMeasurable();', call)
  expect(ready).toBeGreaterThan(-1)
  expect(measure).toBeGreaterThan(ready)
  expect(call).toBeGreaterThan(measure)
  expect(retry).toBeGreaterThan(call)
})

test('fill and measured properties run once after copyfit and before the first pagination measurement', () => {
  const script = composerScript('{}')
  const fit = script.indexOf('fitResults=fitSourceElements()')
  const fill = script.indexOf('fillSourceRegions()', fit)
  const properties = script.indexOf('propertyResults=measureSourceProperties()', fill)
  const paragraphs = script.indexOf('composeParagraphs(document,document', properties)
  const input = script.indexOf('var input=measureInput()', properties)
  expect(fit).toBeGreaterThan(-1)
  expect(fill).toBeGreaterThan(fit)
  expect(properties).toBeGreaterThan(fill)
  expect(paragraphs).toBeGreaterThan(properties)
  expect(input).toBeGreaterThan(paragraphs)
  expect(script.match(/fillSourceRegions\(\)/g)).toHaveLength(1)
  expect(script.match(/propertyResults=measureSourceProperties\(\)/g)).toHaveLength(1)
  expect(script).toContain('properties:propertyResults')
})

test('draws margin content once after composed layout and before preflight completes', () => {
  const script = composerScript('{}')
  const composed = script.indexOf("window.segnaviaLayout.run('composed')")
  const margin = script.indexOf('drawMarginContent(', composed)
  const preflight = script.indexOf('completePreflight(', margin)
  expect(composed).toBeGreaterThan(-1)
  expect(margin).toBeGreaterThan(composed)
  expect(preflight).toBeGreaterThan(margin)
  expect(script.slice(composed).match(/drawMarginContent\(/g)).toHaveLength(1)
})

test('each filled page places its column rules and then its repeated table headers', () => {
  const script = composerScript('{}')
  expect(script).toContain(
    'var placeAbove=function(area,page,textArea,geometry){placeColumnRules(area,page,textArea,geometry);' +
      'placeHeader(area,page,textArea,geometry);};',
  )
  expect(script).toContain('placeAbove(text,page,textArea,geometry);')
})

test('resolves the violation folio helpers when violations are reported, after they are defined', () => {
  const script = composerScript('{}')
  expect(script).toContain('var folioFns=function(){return {linesFor:blockLines,indexForTarget:pageIndexForTarget};};')
  expect(script).toContain('preflightEntries,folioFns())')
})
