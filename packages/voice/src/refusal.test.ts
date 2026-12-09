import { expect, test } from 'bun:test'
import { LexiconRefusedError } from './lexicon-refusal.ts'

test('lexicon refusals share the refusal base', () => {
  const error = new LexiconRefusedError(400, 'bad request')
  expect(error.name).toBe('LexiconRefusedError')
  expect(error.code).toBe('lexicon')
})
