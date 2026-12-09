import { expect, test } from 'bun:test'
import { Deck } from '@segnavia/format'
import type { ResolvedContent } from './controller.ts'
import { deviceShotEntries, setStagePreflightSurface } from './stage-preflight-surface.ts'
import { surfacePreflightFor } from './surface-preflight.ts'

const shot = (key: string) => ({
  key,
  title: key,
  description: null,
  tags: [],
  file: `${key}.png`,
  annotatedFile: null,
  size: { width: 1280, height: 720 },
  scale: 1,
  dir: 'ltr' as const,
  annotations: [],
  capturedAt: 'now',
  meta: {},
})

const deck = Deck.parse({
  title: 'Device coverage',
  slides: [
    { id: 'inline-missing', content: { kind: 'shot', src: 'inline.png', shot: shot('inline') } },
    {
      id: 'inline-complete',
      content: {
        kind: 'shot',
        src: 'complete.png',
        shot: shot('complete'),
        deviceShots: {
          tablet: { src: 'complete-tablet.png', shot: shot('complete-tablet') },
          phone: { src: 'complete-phone.png', shot: shot('complete-phone') },
        },
      },
    },
    { id: 'published', content: { kind: 'shot-ref', href: 'published.json' } },
  ],
})

const published: Extract<ResolvedContent, { kind: 'shot' }> = {
  kind: 'shot',
  src: 'published.png',
  shot: shot('published'),
  deviceShots: { tablet: { src: 'published-tablet.png', shot: shot('published-tablet') } },
}

test('device shot entries cover each missing inline and resolved device only', () => {
  const entries = deviceShotEntries(deck, new Map([['published', published]]))

  expect(entries.get('inline-missing')?.map(({ subject }) => subject)).toEqual(['inline-missing:tablet', 'inline-missing:phone'])
  expect(entries.has('inline-complete')).toBeFalse()
  expect(entries.get('published')?.map(({ subject }) => subject)).toEqual(['published:phone'])
})

test('stage device shot entries dispatch with folios only under an enabled profile', () => {
  const strictTarget = new EventTarget()
  const strictReports: import('@segnavia/format').PreflightReport[] = []
  strictTarget.addEventListener('preflight', (event) =>
    strictReports.push((event as CustomEvent<import('@segnavia/format').PreflightReport>).detail),
  )
  surfacePreflightFor(strictTarget).profile = 'strict'

  setStagePreflightSurface(strictTarget, deck, deck.slides[2] ?? null, published)

  expect(
    strictReports
      .at(-1)
      ?.issues.filter(({ check }) => check === 'device-shot')
      .map(({ subject, location }) => [subject, location?.folio]),
  ).toEqual([
    ['inline-missing:tablet', '1'],
    ['inline-missing:phone', '1'],
    ['published:phone', '3'],
  ])

  const defaultTarget = new EventTarget()
  const defaultReports: unknown[] = []
  defaultTarget.addEventListener('preflight', (event) => defaultReports.push(event))
  setStagePreflightSurface(defaultTarget, deck, deck.slides[2] ?? null, published)
  expect(defaultReports).toEqual([])
})
