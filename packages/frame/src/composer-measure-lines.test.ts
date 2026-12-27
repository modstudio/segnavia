import { expect, test } from 'bun:test'
import { groupedLineBoxes, type MeasuredLineBox } from './composer-measure.ts'

const line = (top: number, bottom: number, width?: number): MeasuredLineBox => ({ top, bottom, ...(width === undefined ? {} : { width }) })

test.each([
  ['superscript', [line(10, 20), line(6, 14)]],
  ['subscript', [line(10, 20), line(16, 24)]],
  ['note marker', [line(10, 20), line(7, 15)]],
  ['larger inline text', [line(10, 20), line(5, 25)]],
  ['smaller inline text', [line(10, 20), line(12, 18)]],
])('groups a visual line containing %s once', (_name, boxes) => {
  expect(groupedLineBoxes([], boxes)).toEqual([
    { top: Math.min(...boxes.map((box) => box.top)), bottom: Math.max(...boxes.map((box) => box.bottom)) },
  ])
})

test('does not merge adjacent lines whose tight line boxes overlap', () => {
  expect(groupedLineBoxes([], [line(10, 20), line(18, 28)])).toEqual([line(10, 20), line(18, 28)])
})

test('a drop cap spanning several lines remains separate without stretching them', () => {
  expect(groupedLineBoxes([], [line(10, 20), line(20, 30), line(30, 40), line(8, 42)])).toEqual([
    line(8, 42),
    line(10, 20),
    line(20, 30),
    line(30, 40),
  ])
})

test('a tall inline box does not bridge two visual lines', () => {
  expect(groupedLineBoxes([], [line(10, 20), line(20, 30), line(8, 32)])).toEqual([line(8, 32), line(10, 20), line(20, 30)])
})

test('ruby annotation geometry does not merge neighbouring lines', () => {
  expect(groupedLineBoxes([], [line(10, 22), line(20, 32)])).toEqual([line(10, 22), line(20, 32)])
})

test('box order does not change visual line grouping', () => {
  const boxes = [line(20, 30), line(16, 24), line(10, 20), line(6, 14)]
  expect(groupedLineBoxes([], boxes)).toEqual(groupedLineBoxes([], [...boxes].reverse()))
})

test('a line with both superscript and subscript counts once', () => {
  expect(groupedLineBoxes([], [line(10, 20, 100), line(6, 14, 5), line(16, 24, 5)])).toEqual([line(6, 24)])
})

test('narrow markers do not become the typical height when they outnumber body lines', () => {
  const boxes = [
    line(10, 20, 100),
    line(6, 14, 5),
    line(7, 15, 5),
    line(30, 40, 100),
    line(26, 34, 5),
    line(27, 35, 5),
    line(50, 60, 100),
    line(46, 54, 5),
    line(47, 55, 5),
  ]
  expect(groupedLineBoxes([], boxes)).toEqual([line(6, 20), line(26, 40), line(46, 60)])
})

test('a paragraph containing only one tall box has one line', () => {
  expect(groupedLineBoxes([], [line(8, 42, 20)])).toEqual([line(8, 42)])
})
