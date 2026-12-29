import { expect, test } from 'bun:test'
import { continuedPathData, pathOverhang, pathTextRoom } from './bridge-path-fit.ts'

const at = (anchor: string, rtl: boolean, offset = 30) => ({ anchor, rtl, offset, length: 100 })

test('the room on a path follows the anchor and the direction', () => {
  expect(pathTextRoom(at('start', false))).toBe(70)
  expect(pathTextRoom(at('end', false))).toBe(30)
  expect(pathTextRoom(at('start', true))).toBe(30)
  expect(pathTextRoom(at('end', true))).toBe(70)
  expect(pathTextRoom(at('middle', true))).toBe(60)
})

test('an offset off the path leaves no room, whichever way the line grows', () => {
  expect(pathTextRoom(at('start', false, 120))).toBe(0)
  expect(pathTextRoom(at('end', false, 120))).toBe(0)
  expect(pathTextRoom(at('start', false, -10))).toBe(0)
  expect(pathTextRoom(at('start', true, -10))).toBe(0)
  expect(pathTextRoom(at('middle', false, 120))).toBe(0)
})

test('the overhang falls on the side the anchor grows toward', () => {
  expect(pathOverhang(at('start', false), 90)).toEqual({ before: 0, after: 21 })
  expect(pathOverhang(at('start', true), 90)).toEqual({ before: 61, after: 0 })
  expect(pathOverhang(at('middle', false, 50), 120)).toEqual({ before: 11, after: 11 })
})

test('a continued path keeps the meaning of what followed its leading moveto', () => {
  const start = { x: -5, y: 0 }
  const end = { x: 30, y: 0 }
  expect(continuedPathData('m10 20 5 0z', start, end)).toBe('M -5 0 L 10 20 M 10 20 l 5 0z L 30 0')
  expect(continuedPathData('M.5.5C1 1 2 2 3 3', undefined, end)).toBe('M .5 .5 C1 1 2 2 3 3 L 30 0')
  expect(continuedPathData('M10-20 30 40', start, undefined)).toBe('M -5 0 L 10 -20 M 10 -20 L 30 40')
  expect(continuedPathData('L1 1', start, end)).toBeUndefined()
})
