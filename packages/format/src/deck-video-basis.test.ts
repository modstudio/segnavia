import { describe, expect, test } from 'bun:test'
import type { Deck } from './deck.ts'
import { deckVideoBasis, deckVideoBasisInputs } from './deck-video-basis.ts'

const deck = {
  title: 'Video',
  size: { width: 1280, height: 720 },
  layout: 'responsive',
  fit: 'contain',
  frame: false,
  scripts: 'refuse',
  slides: [{ id: 'one', notes: 'private', content: { kind: 'html', html: '<h1>One</h1>' }, holdMs: 1000 }],
} as Deck
const options = { size: { width: 1920, height: 1080 }, fps: 30, captions: false, untimedHoldMs: 5000, device: 'desktop' as const }

describe('deckVideoBasis', () => {
  test('is stable and ignores notes', () => {
    const first = deck.slides[0]
    if (!first) throw new Error('Expected one slide.')
    expect(deckVideoBasis(deck, options)).toBe(deckVideoBasis(structuredClone(deck), { ...options, size: { ...options.size } }))
    expect(deckVideoBasis(deck, options)).toBe(deckVideoBasis({ ...deck, slides: [{ ...first, notes: 'changed' }] }, options))
  })

  test('changes with every picture input', () => {
    const basis = deckVideoBasis(deck, options)
    expect(deckVideoBasis({ ...deck, title: 'Other' }, options)).not.toBe(basis)
    expect(deckVideoBasis(deck, { ...options, size: { width: 1080, height: 1080 } })).not.toBe(basis)
    expect(deckVideoBasis(deck, { ...options, fps: 24 })).not.toBe(basis)
    expect(deckVideoBasis(deck, { ...options, captions: true })).not.toBe(basis)
    expect(deckVideoBasis(deck, { ...options, untimedHoldMs: 4000 })).not.toBe(basis)
    expect(deckVideoBasis(deck, { ...options, device: 'phone' })).not.toBe(basis)
    expect(deckVideoBasis(deck, { ...options, css: 'body{color:red}' })).not.toBe(basis)
    expect(deckVideoBasis(deck, { ...options, playerCss: 'segnavia-player::part(caption){color:red}' })).not.toBe(basis)
    expect(deckVideoBasis(deck, { ...options, day: { date: '2026-12-06', zone: 'UTC', kind: 'current' } })).not.toBe(basis)
    expect(deckVideoBasis(deck, { ...options, playerStyle: { '--segnavia-font': 'Host Sans' } })).not.toBe(basis)
  })

  test('omitted options have the same basis as the resolved render inputs', () => {
    const raw = { size: { width: 1080, height: 1920 } }
    expect(deckVideoBasis(deck, raw)).toBe(deckVideoBasis(deck, deckVideoBasisInputs(deck, raw)))
  })

  test('empty and absent css have the same basis', () => {
    expect(deckVideoBasis(deck, options)).toBe(deckVideoBasis(deck, { ...options, css: '' }))
    expect(deckVideoBasisInputs(deck, options)).toEqual(deckVideoBasisInputs(deck, { ...options, css: '' }))
  })

  test('empty and absent player css have the same basis', () => {
    expect(deckVideoBasis(deck, options)).toBe(deckVideoBasis(deck, { ...options, playerCss: '' }))
    expect(deckVideoBasisInputs(deck, options)).toEqual(deckVideoBasisInputs(deck, { ...options, playerCss: '' }))
  })

  test('empty and absent player styles have the same basis', () => {
    expect(deckVideoBasis(deck, options)).toBe(deckVideoBasis(deck, { ...options, playerStyle: {} }))
    expect(deckVideoBasisInputs(deck, options)).toEqual(deckVideoBasisInputs(deck, { ...options, playerStyle: {} }))
  })
})
