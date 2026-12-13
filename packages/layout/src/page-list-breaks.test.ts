import { expect, test } from 'bun:test'
import { pageListPlanRefusal } from './page-list-breaks.ts'
import { block, flow, input } from './paginate-book.test-helper.ts'

const list = {
  version: 1 as const,
  pages: [
    { first: 'word-1', last: 'word-2' },
    { first: 'word-3', last: 'word-4' },
  ],
}

const matchingFlows = [
  flow('passage', 'chapter', [
    block('text', 'p', 1, 1, 4, 0, {
      lineEdgeOwners: [
        { first: 'word-1', last: 'word-1' },
        { first: 'word-2', last: 'word-2' },
        { first: 'word-3', last: 'word-3' },
        { first: 'word-4', last: 'word-4' },
      ],
    }),
  ]),
]
const matchingPages = [
  { windows: [{ flow: 'passage', start: 0, end: 20, top: 0, column: 0, columns: 1 }] },
  { windows: [{ flow: 'passage', start: 20, end: 40, top: 0, column: 0, columns: 1 }] },
]

test('post-check refuses the first saved page whose range moved', () => {
  const flows = [
    flow('passage', 'chapter', [
      block('text', 'p', 1, 1, 2, 0, {
        lineEdgeOwners: [
          { first: 'word-1', last: 'word-1' },
          { first: 'word-2', last: 'word-4' },
        ],
      }),
    ]),
  ]
  const pages = [
    { windows: [{ flow: 'passage', start: 0, end: 10, top: 0, column: 0, columns: 1 }] },
    { windows: [{ flow: 'passage', start: 10, end: 20, top: 0, column: 0, columns: 1 }] },
  ]
  expect(pageListPlanRefusal(list, flows, pages)).toContain('Page 1 (word-1 to word-2) no longer fits')
})

test('post-check refuses content past the saved last page', () => {
  expect(pageListPlanRefusal(list, matchingFlows, [...matchingPages, { windows: [] }])).toContain('Page 3 has content past')
})

test('post-check refuses the first saved page whose starting mark moved', () => {
  const measurements = input({
    flows: [flow('passage', 'chapter', [block('text', 'p', 1, 1, 1, 0, { lineEdgeOwners: [{ first: 'word-0', last: 'word-2' }] })])],
  })
  const pages = [{ windows: [{ flow: 'passage', start: 0, end: 10, top: 0, column: 0, columns: 1 }] }]
  expect(pageListPlanRefusal(list, measurements.flows, pages)).toContain('Page 1 starts at "word-0", but the page list expects "word-1"')
})

test('post-check refuses the first saved page with no composed page', () => {
  expect(pageListPlanRefusal(list, matchingFlows, matchingPages.slice(0, 1))).toContain('Page 2 from the page list has no composed page')
})
