import { expect, test } from 'bun:test'
import { runInNewContext } from 'node:vm'
import { composerFailureHandlers } from '../../packages/frame/src/composition-failure.ts'

test('a composer script error names the composer and a refusal keeps its own words', () => {
  const reported: string[] = []
  const document = { documentElement: { setAttribute: (_name: string, text: string) => reported.push(text) } }
  const window = { addEventListener: () => {} }

  runInNewContext(`${composerFailureHandlers()}failScript(new ReferenceError('x is not defined'));failScript(new Error('shorten it'));`, {
    window,
    document,
  })

  expect(reported).toEqual(['page composer: x is not defined', 'shorten it'])
})
