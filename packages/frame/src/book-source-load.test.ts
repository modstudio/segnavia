import { afterEach, expect, test } from 'bun:test'
import { SegnaviaBook } from './book.ts'

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

test('an option set while a new src loads leaves that load to finish', async () => {
  const pending = Promise.withResolvers<Response>()
  globalThis.fetch = Object.assign(() => pending.promise, { preconnect() {} })
  const book = new SegnaviaBook()
  let mounts = 0
  Reflect.set(book, 'mount', () => mounts++)
  book.view = { html: '<main>A</main>', title: 'A' }
  const loading = book.attributeChangedCallback('src', null, 'https://example.test/b.json')
  book.followLinks = { protocols: ['https:'] }
  pending.resolve(Response.json({ html: '<main>B</main>', title: 'B' }))
  await loading
  expect(book.view).toHaveProperty('title', 'B')
  expect(mounts).toBe(2)
})

test('an option set while a new src loads reaches the held book when that load fails', async () => {
  const pending = Promise.withResolvers<Response>()
  globalThis.fetch = Object.assign(() => pending.promise, { preconnect() {} })
  const book = new SegnaviaBook()
  const mounts: unknown[] = []
  Reflect.set(book, 'mount', () => mounts.push(book.view))
  book.view = { html: '<main>A</main>', title: 'A' }
  const loading = book.attributeChangedCallback('src', null, 'https://example.test/b.json')
  book.followLinks = { protocols: ['https:'] }
  pending.resolve(new Response(null, { status: 404 }))
  await loading
  expect(mounts).toHaveLength(2)
  expect(mounts[1]).toHaveProperty('title', 'A')
})
