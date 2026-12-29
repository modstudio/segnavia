import { expect, test } from 'bun:test'
import { SLOT_LINES_LIMIT, type SlotDeclaration } from '@segnavia/format'
import { prepareSlots } from './slots.ts'

test('path lines follow page order, and measuring a page again replaces its lines', async () => {
  const declared: SlotDeclaration[] = [{ key: 'name', label: 'Name', type: 'text', required: false, overflow: 'shrink', minSize: 6 }]
  const prepared = await prepareSlots(declared, { fill: { id: 'x', values: { name: 'Mina' } } })
  prepared.apply('<p data-slot-value="name">Name</p>')
  const line = (size: number) => ({ name: [{ size, length: size * 4 }] })
  prepared.mergeFit({ name: 'fit' }, { ...line(20), injected: [{ size: 1, length: 1 }] }, 1)
  prepared.mergeFit({ name: 'fit' }, line(10), 0)
  expect(prepared.mergeFit({ name: 'fit' }, line(20), 1).lines).toEqual({ name: [...line(10).name, ...line(20).name] })
  expect(prepared.mergeFit({ name: 'fit' }, undefined, 0).lines).toEqual(line(20))
  expect(prepared.mergeFit({ name: 'fit' }, undefined, 1)).not.toHaveProperty('lines')
})

test('one slot reports at most the line limit across pages', async () => {
  const declared: SlotDeclaration[] = [{ key: 'name', label: 'Name', type: 'text', required: false, overflow: 'shrink', minSize: 6 }]
  const prepared = await prepareSlots(declared, { fill: { id: 'x', values: { name: 'Mina' } } })
  prepared.apply('<p data-slot-value="name">Name</p>')
  const page = { name: Array.from({ length: SLOT_LINES_LIMIT }, () => ({ size: 1, length: 1 })) }
  prepared.mergeFit({ name: 'fit' }, page, 0)
  expect(prepared.mergeFit({ name: 'fit' }, page, 1).lines?.['name']).toHaveLength(SLOT_LINES_LIMIT)
})
