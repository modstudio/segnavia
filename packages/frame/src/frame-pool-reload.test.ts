import { afterAll, beforeAll, expect, test } from 'bun:test'
import { Deck } from '@segnavia/format'
import { initialDeckState } from './controller-types.ts'
import { harness, installFramePoolTestDocument } from './frame-pool.test-helper.ts'

let restoreDocument = () => {}
beforeAll(() => {
  restoreDocument = installFramePoolTestDocument()
})
afterAll(() => restoreDocument())

test('an unchanged shown frame survives a reordered deck and receives its new title', () => {
  const first = Deck.parse({
    title: 'Deck',
    scripts: 'refuse',
    slides: ['a', 'b', 'c'].map((id) => ({ id, content: { kind: 'html' as const, html: `<p>${id}</p>` } })),
  })
  const reordered = Deck.parse({ ...first, slides: [first.slides[1], first.slides[0], first.slides[2]] })
  const content = { kind: 'html' as const, html: '<p>a</p>' }
  const { host, pool, controller, options } = harness([content])
  options.neighbors = false
  options.frameTitle = (title, number) => `${title} — slide ${number}`
  const shown = (deck: typeof first, index: number, html = content) => ({
    ...initialDeckState(),
    deck,
    index,
    slide: deck.slides[index] ?? null,
    content: html,
  })

  pool.update(shown(first, 0), controller, options)
  const frame = pool.shownFrame('a')
  pool.update(shown(reordered, 1, { ...content }), controller, options)

  expect(pool.shownFrame('a')).toBe(frame)
  expect(frame?.isConnected).toBeTrue()
  expect(frame?.title).toBe('Deck — slide 2')
  expect(host.querySelectorAll('iframe')).toHaveLength(1)
})

test('a changed shown slide rebuilds its frame after a deck reload', () => {
  const first = Deck.parse({ title: 'Deck', scripts: 'refuse', slides: [{ id: 'a', content: { kind: 'html', html: '<p>First</p>' } }] })
  const changed = Deck.parse({ title: 'Deck', scripts: 'refuse', slides: [{ id: 'a', content: { kind: 'html', html: '<p>Changed</p>' } }] })
  const initialContent = { kind: 'html' as const, html: '<p>First</p>' }
  const changedContent = { kind: 'html' as const, html: '<p>Changed</p>' }
  const { pool, controller, options } = harness([initialContent])
  options.neighbors = false
  const shown = (deck: typeof first, content: typeof initialContent) => ({
    ...initialDeckState(),
    deck,
    index: 0,
    slide: deck.slides[0] ?? null,
    content,
  })

  pool.update(shown(first, initialContent), controller, options)
  const frame = pool.shownFrame('a')
  pool.update(shown(changed, changedContent), controller, options)

  expect(pool.shownFrame('a')).not.toBe(frame)
  expect(frame?.isConnected).toBeFalse()
})
