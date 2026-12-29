import { expect, test } from 'bun:test'
import { runInNewContext } from 'node:vm'
import { composerFailureHandlers } from '../../packages/frame/src/composition-failure.ts'

test('a composer script error names the composer and a refusal keeps its own words', () => {
  const reported: string[] = []
  const document = { documentElement: { setAttribute: (_name: string, text: string) => reported.push(text) } }
  const listeners = new Set<(event: { message: string }) => void>()
  const window = {
    addEventListener: (_type: string, listener: (event: { message: string }) => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: (event: { message: string }) => void) => listeners.delete(listener),
  }

  runInNewContext(`${composerFailureHandlers()}failScript(new ReferenceError('x is not defined'));failScript(new Error('shorten it'));`, {
    window,
    document,
  })

  expect(reported).toEqual(['page composer: x is not defined', 'shorten it'])
})

test('an error during set-up is reported once through the window', () => {
  const reported: string[] = []
  const document = { documentElement: { setAttribute: (_name: string, text: string) => reported.push(text) } }
  let listener: ((event: { message: string }) => void) | undefined
  const window = {
    addEventListener: (_type: string, added: (event: { message: string }) => void) => {
      listener = added
    },
    removeEventListener: () => {
      listener = undefined
    },
  }
  runInNewContext(composerFailureHandlers(), { window, document })
  listener?.({ message: 'set-up broke' })

  expect(reported).toEqual(['set-up broke'])
  expect(listener).toBeUndefined()
})
