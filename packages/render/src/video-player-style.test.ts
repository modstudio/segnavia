import { describe, expect, test } from 'bun:test'
import { PLAYER_STYLE_PROPERTIES } from '@segnavia/format'
import { parseVideoPlayerStyle } from './video-player-style.ts'

describe('deckVideo playerStyle', () => {
  test('accepts every public property and literal values', () => {
    const value = Object.fromEntries(PLAYER_STYLE_PROPERTIES.map((name) => [name, '12px']))
    expect(parseVideoPlayerStyle(value)).toEqual(value)
    expect(parseVideoPlayerStyle({})).toEqual({})
  })

  test.each([[null], [[]], ['bad'], [new Date()]])('refuses non-plain value %p', (value) => {
    expect(() => parseVideoPlayerStyle(value)).toThrow('playerStyle needs to be a plain object')
  })

  test('refuses an unknown name and gives the accepted names', () => {
    expect(() => parseVideoPlayerStyle({ '--segnavia-accent': 'red' })).toThrow(
      'entry "--segnavia-accent" is not a geometry property; use one of --segnavia-rail-size',
    )
    expect(() => parseVideoPlayerStyle({ '--segnavia-accent': 'red' })).toThrow('move appearance to playerCss')
  })

  test.each([
    ['', 'empty'],
    ['x'.repeat(257), 'overlong'],
    ['red;', 'semicolon'],
    ['{red', 'opening brace'],
    ['red}', 'closing brace'],
    ['<red', 'opening angle'],
    ['red>', 'closing angle'],
    ['red!important', 'bang'],
    ['URL(image.png)', 'URL'],
    ['Var(--host-color)', 'variable'],
  ])('refuses a %s value (%s)', (value) => {
    expect(() => parseVideoPlayerStyle({ '--segnavia-caption-size': value })).toThrow(
      'entry "--segnavia-caption-size" has an invalid value; pass a non-empty string of at most 256 characters',
    )
  })

  test('refuses a non-string value', () => {
    expect(() => parseVideoPlayerStyle({ '--segnavia-caption-size': 12 })).toThrow('entry "--segnavia-caption-size" has an invalid value')
  })
})
