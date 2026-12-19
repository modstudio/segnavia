import { expect, test } from 'bun:test'
import {
  authorColumnCount,
  authorColumnGap,
  authorColumnRule,
  authorColumnWidth,
  measuredAuthorColumnRuns,
  uniformTransformScale,
} from './composer-column-containers.ts'

test('author columns prefer a computed count and fall back to data-columns', () => {
  expect(authorColumnCount('3', '2')).toBe(3)
  expect(authorColumnCount('auto', '2')).toBe(2)
  expect(authorColumnCount('auto', null)).toBeNaN()
})

test('author column rules retain visible computed values and omit non-drawing rules', () => {
  expect(authorColumnRule({ columnRuleColor: 'rgb(1, 2, 3)', columnRuleStyle: 'dashed', columnRuleWidth: '3px' })).toEqual({
    color: 'rgb(1, 2, 3)',
    style: 'dashed',
    width: 3,
  })
  expect(authorColumnRule({ columnRuleColor: 'red', columnRuleStyle: 'none', columnRuleWidth: '3px' })).toBeUndefined()
  expect(authorColumnRule({ columnRuleColor: 'red', columnRuleStyle: 'solid', columnRuleWidth: '0px' })).toBeUndefined()
})

test('author column width uses the computed gap including normal', () => {
  expect(authorColumnGap('normal', '16px')).toBe(16)
  expect(authorColumnGap('24px', '16px')).toBe(24)
  expect(authorColumnWidth(500, 2, 24)).toBe(238)
})

test('only uniform scale and translation transforms are accepted', () => {
  expect(uniformTransformScale('none')).toBe(1)
  expect(uniformTransformScale('matrix(0.8226, 0, 0, 0.8226, 12, 4)')).toBe(0.8226)
  expect(uniformTransformScale('matrix(1, 0, 0, 2, 0, 0)')).toBeUndefined()
  expect(uniformTransformScale('matrix(1, 0.2, 0, 1, 0, 0)')).toBeUndefined()
})

test('spanning line boxes split a container into distinct column runs', () => {
  const lines = Array.from({ length: 7 }, (_, index) => ({ top: index * 10, bottom: index * 10 + 10 }))
  expect(
    measuredAuthorColumnRuns(
      lines,
      { top: 0, bottom: 70 },
      [
        { top: 20, bottom: 30 },
        { top: 50, bottom: 60 },
      ],
      2,
    ),
  ).toEqual([
    { start: 0, end: 2, columns: 2 },
    { start: 3, end: 5, columns: 2 },
    { start: 6, end: 7, columns: 2 },
  ])
})
