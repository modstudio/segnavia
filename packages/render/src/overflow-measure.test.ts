import { describe, expect, test } from 'bun:test'
import { aggregatedOverflow, type HorizontalBox, horizontalOverflow, type OverflowFacts } from './overflow-measure.ts'

const UNCLIPPED = { left: Number.NEGATIVE_INFINITY, right: Number.POSITIVE_INFINITY }

test('an ancestor-clipped element is reported without raising the print scale', () => {
  const contribution = { clippedStart: 0, clippedEnd: 60, rightOverflow: 0 }
  expect(horizontalOverflow({ left: 360, right: 460 }, { left: 0, right: 400 }, 400, false)).toEqual(contribution)
  // A clip that shares nothing with the element shows none of it, even beyond the page's right edge.
  expect(horizontalOverflow({ left: 360, right: 460 }, { left: 500, right: 900 }, 400, false)).toEqual(contribution)
})

test('overflow visible through an ancestor clip margin raises the print scale', () => {
  expect(horizontalOverflow({ left: 360, right: 460 }, { left: -100, right: 500 }, 400, false)).toEqual({
    clippedStart: 0,
    clippedEnd: 60,
    rightOverflow: 60,
  })
})

interface TreeNode {
  name: string
  box?: HorizontalBox
  clip?: HorizontalBox
  galley?: boolean
  papers?: boolean
  next?: TreeNode
  children?: TreeNode[]
}

function linked(node: TreeNode): TreeNode {
  node.children?.forEach((child, index, siblings) => {
    const next = siblings[index + 1]
    if (next) child.next = next
    linked(child)
  })
  return node
}

function aggregated(root: TreeNode, facts: Partial<OverflowFacts> = {}) {
  return aggregatedOverflow<TreeNode>(
    linked(root),
    {
      unprinted: (node) => node.galley === true,
      holdsPapers: (node) => node.papers === true,
      box: (node) => node.box,
      clip: (node) => node.clip,
      firstChild: (node) => node.children?.[0] ?? null,
      nextSibling: (node) => node.next ?? null,
      locator: (node) => node.name,
    },
    { extent: 400, endOverflow: 0, extentClipped: false, rtl: false, pageWidth: 400, ...facts },
  )
}

describe('aggregated overflow', () => {
  test('intersects nested clips for the scale while reporting every element in document order', () => {
    const report = aggregated({
      name: 'root',
      box: { left: 0, right: 400 },
      clip: { left: 0, right: 450 },
      children: [
        {
          name: 'outer',
          box: { left: 0, right: 500 },
          clip: { left: 0, right: 430 },
          children: [{ name: 'inner', box: { left: -30, right: 520 } }],
        },
        { name: 'sibling', box: { left: 0, right: 440 } },
      ],
    })
    expect(report).toMatchObject({
      extent: 400,
      clippedStart: 30,
      clippedEnd: 120,
      rightOverflow: 50,
      elements: [
        { locator: 'outer', clippedStart: 0, clippedEnd: 100 },
        { locator: 'inner', clippedStart: 30, clippedEnd: 120 },
        { locator: 'sibling', clippedStart: 0, clippedEnd: 40 },
      ],
    })
  })

  test('tells the elements inside the papers from those before and after them', () => {
    const wide = (name: string) => ({ name, box: { left: 0, right: 410 } })
    const papers = { ...wide('pages'), papers: true, children: [wide('one'), wide('two')] }
    const report = aggregated({ name: 'body', children: [wide('banner'), papers, wide('footer')] })
    expect(report.elements.map(({ locator }) => locator)).toEqual(['banner', 'pages', 'one', 'two', 'footer'])
    expect(report.paperElements).toEqual({ start: 2, end: 4 })
  })

  test('visits the descendants of an element that draws no box', () => {
    const report = aggregated({ name: 'contents', children: [{ name: 'child', box: { left: 0, right: 410 } }] })
    expect(report.elements).toEqual([{ locator: 'child', clippedStart: 0, clippedEnd: 10 }])
    expect(report.rightOverflow).toBe(10)
  })

  test('reads right-to-left overflow from the left edge and starts its right overflow at zero', () => {
    const report = aggregated(
      { name: 'root', children: [{ name: 'wide', box: { left: -25, right: 405 } }] },
      { rtl: true, extent: 425, endOverflow: 25 },
    )
    expect(report).toMatchObject({
      extent: 425,
      clippedStart: 5,
      clippedEnd: 25,
      rightOverflow: 5,
      elements: [{ locator: 'wide', clippedStart: 5, clippedEnd: 25 }],
    })
  })

  test('starts the maxima from the scroll extent and ignores a clipped extent for the scale', () => {
    const root = { name: 'root', box: { left: 0, right: 400 } }
    expect(aggregated(root, { endOverflow: 70 })).toMatchObject({ clippedEnd: 70, rightOverflow: 70 })
    expect(aggregated(root, { endOverflow: 70, extentClipped: true })).toMatchObject({ clippedEnd: 70, rightOverflow: 0 })
  })

  test('skips a galley and everything in it', () => {
    const galley = { name: 'galley', galley: true, box: UNCLIPPED, children: [{ name: 'line', box: { left: 0, right: 900 } }] }
    expect(aggregated({ name: 'root', children: [galley] })).toMatchObject({ clippedEnd: 0, rightOverflow: 0, elements: [] })
  })

  test('keeps the first twenty elements and still measures the rest', () => {
    const children = Array.from({ length: 25 }, (_, index) => ({ name: `item-${String(index)}`, box: { left: 0, right: 401 + index } }))
    const report = aggregated({ name: 'root', children })
    expect(report.elements.map(({ locator }) => locator)).toEqual(children.slice(0, 20).map(({ name }) => name))
    expect(report.clippedEnd).toBe(25)
  })
})
