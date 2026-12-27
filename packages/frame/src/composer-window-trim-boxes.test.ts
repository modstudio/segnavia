import { expect, test } from 'bun:test'
import { collapsedTrimMargin, type TrimBox, type TrimBoxStyle, trimBlockContainer } from './composer-window-trim-boxes.ts'

interface Box extends TrimBox<Box> {
  readonly style: Partial<TrimBoxStyle>
}

const unstyled: TrimBoxStyle = {
  display: 'block',
  cssFloat: 'none',
  position: 'static',
  overflow: 'visible',
  marginTop: '0px',
  marginBottom: '0px',
  paddingTop: '0px',
  paddingBottom: '0px',
  borderTopWidth: '0px',
  borderBottomWidth: '0px',
}

const styleFor = (element: Box): TrimBoxStyle => ({ ...unstyled, ...element.style })

const box = (style: Partial<TrimBoxStyle>, children: Box[] = [], text = ''): Box => ({
  style,
  children,
  childNodes: text ? [{ nodeType: 3, textContent: text }] : [],
})

test('a margin collapses through the unseparated first blocks under it', () => {
  const quote = box({ marginTop: '16px' }, [], 'text')
  const wrapper = box({ marginTop: '10px' }, [box({ marginTop: '4px' }, [quote])])
  expect(collapsedTrimMargin(wrapper, 'Top', styleFor)).toBe(16)
})

test('padding and a skipped float stop or pass the collapse', () => {
  const inner = box({ marginTop: '16px' }, [], 'text')
  expect(collapsedTrimMargin(box({ marginTop: '10px', paddingTop: '1px' }, [inner]), 'Top', styleFor)).toBe(10)
  const floated = box({ marginTop: '40px', cssFloat: 'left' }, [], 'text')
  expect(collapsedTrimMargin(box({ marginTop: '2px' }, [floated, inner]), 'Top', styleFor)).toBe(16)
})

test('text or an inline box beside the blocks makes the container one whole', () => {
  const block = box({}, [], 'text')
  expect(trimBlockContainer(box({}, [block]), styleFor)).toBe(true)
  expect(trimBlockContainer(box({}, [block], 'loose words'), styleFor)).toBe(false)
  expect(trimBlockContainer(box({}, [block, box({ display: 'inline' })]), styleFor)).toBe(false)
  expect(trimBlockContainer(box({}, [], 'a paragraph'), styleFor)).toBe(false)
})
