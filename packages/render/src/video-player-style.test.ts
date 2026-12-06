import { describe, expect, test } from 'bun:test'
import { PLAYER_STYLE_PROPERTIES } from '@segnavia/format'
import { parseVideoPlayerStyle, parseVideoTheme } from './video-player-style.ts'

describe('deckVideo playerStyle', () => {
  test('accepts every public property and literal values', () => {
    const value = Object.fromEntries(PLAYER_STYLE_PROPERTIES.map((name) => [name, name === '--segnavia-font' ? 'Host Sans, sans-serif' : '12px']))
    expect(parseVideoPlayerStyle(value)).toEqual(value)
    expect(parseVideoPlayerStyle({})).toEqual({})
  })

  test.each([[null], [[]], ['bad'], [new Date()]])('refuses non-plain value %p', (value) => {
    expect(() => parseVideoPlayerStyle(value)).toThrow('playerStyle needs to be a plain object')
  })

  test('refuses an unknown name and gives the accepted names', () => {
    expect(() => parseVideoPlayerStyle({ '--host-color': 'red' })).toThrow('entry "--host-color" is not a player property; use one of --segnavia-bg')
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
    expect(() => parseVideoPlayerStyle({ '--segnavia-accent': value })).toThrow(
      'entry "--segnavia-accent" has an invalid value; pass a non-empty string of at most 256 characters',
    )
  })

  test('refuses a non-string value', () => {
    expect(() => parseVideoPlayerStyle({ '--segnavia-accent': 12 })).toThrow('entry "--segnavia-accent" has an invalid value')
  })
})

describe('deckVideo theme', () => {
  test('accepts light, dark and omission', () => {
    expect(parseVideoTheme('light')).toBe('light')
    expect(parseVideoTheme('dark')).toBe('dark')
    expect(parseVideoTheme(undefined)).toBeUndefined()
  })

  test.each(['auto', '', true, null])('refuses %p', (value) => {
    expect(() => parseVideoTheme(value)).toThrow('pass light, dark or omit theme to clear this refusal')
  })
})
