import { expect, test } from 'bun:test'
import { type PrintedPagesComposeClock, PrintedPagesComposeTasks } from './printed-pages-compose-tasks.ts'

function clock(): PrintedPagesComposeClock & { pending(): number; runNext(): void } {
  const tasks = new Map<number, () => void>()
  let id = 0
  return {
    set: (callback) => {
      tasks.set(++id, callback)
      return id
    },
    clear: (timer) => {
      tasks.delete(timer)
    },
    pending: () => tasks.size,
    runNext: () => {
      const next = tasks.entries().next().value
      if (!next) return
      const [timer, callback] = next
      tasks.delete(timer)
      callback()
    },
  }
}

test('composition runs one paper per task and cancellation stops the queue', () => {
  const time = clock()
  const composed: number[] = []
  const tasks = new PrintedPagesComposeTasks(time)

  tasks.schedule([1, 2, 3], (page) => composed.push(page))
  time.runNext()
  expect({ composed, pending: time.pending() }).toEqual({ composed: [1], pending: 1 })
  tasks.cancel()
  time.runNext()
  expect(composed).toEqual([1])
})

test('a new composition queue replaces pending papers', () => {
  const time = clock()
  const composed: number[] = []
  const tasks = new PrintedPagesComposeTasks(time)

  tasks.schedule([1, 2], (page) => composed.push(page))
  tasks.schedule([3, 4], (page) => composed.push(page))
  time.runNext()
  expect(composed).toEqual([3])
  time.runNext()
  expect(composed).toEqual([3, 4])
})
