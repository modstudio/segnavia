import { expect, test } from 'bun:test'
import type { FormsOption } from './bridge.ts'
import { definePlayerForwardedPropertyAccessors } from './player-forwarded-properties.ts'

test('a player forwards a form refusal to both its controller and its stage', () => {
  class Host {
    controller = { forms: undefined as FormsOption | undefined }
    stage = { forms: undefined as FormsOption | undefined }
  }
  definePlayerForwardedPropertyAccessors(Host.prototype)
  const player = new Host() as Host & { forms: FormsOption | undefined }
  player.forms = 'refuse'
  expect(player.controller.forms).toBe('refuse')
  expect(player.stage.forms).toBe('refuse')
})

test('a player gives followLinks to its stage, which raises the event, and reads it back', () => {
  class Host {
    controller = {}
    stage: { followLinks?: object } = {}
  }
  definePlayerForwardedPropertyAccessors(Host.prototype)
  const player = new Host()
  const policy = { protocols: ['https:'] }
  Reflect.set(player, 'followLinks', policy)
  expect(player.stage.followLinks).toBe(policy)
  expect(Reflect.get(player, 'followLinks')).toBe(policy)
})
