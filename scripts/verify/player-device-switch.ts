import type { Harness } from './harness.ts'

const PLAYER = 'segnavia-player'
const NARRATION = {
  text: 'Hello there friend',
  words: [
    { text: 'Hello', startMs: 0, endMs: 300 },
    { text: 'there', startMs: 300, endMs: 600 },
    { text: 'friend', startMs: 600, endMs: 900 },
  ],
  durationMs: 900,
  audio: null,
}

interface Box {
  top: number
  right: number
  bottom: number
  left: number
  width: number
  height: number
}

function visibleBox(box: Box | null): box is Box {
  return Boolean(box && box.width > 0 && box.height > 0)
}

function boxesOverlap(a: Box, b: Box): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

async function mountDevicePlayer(h: Harness, dir?: 'rtl') {
  await h.page.locator(PLAYER).evaluate(
    async (player, input) => {
      const host = player as HTMLElement & { controller: { load(deck: unknown): Promise<void> } }
      host.setAttribute('rail', '')
      host.setAttribute('controls', 'below')
      host.setAttribute('devices', 'desktop tablet phone')
      await host.controller.load({
        type: 'document',
        kind: 'deck',
        title: 'Compact devices',
        settings: { dir: input.dir },
        size: { width: 1280, height: 720 },
        children: [
          { type: 'slide', id: 'a', content: { kind: 'html', html: '<p>A</p>' }, narration: input.narration },
          { type: 'slide', id: 'b', content: { kind: 'html', html: '<p>B</p>' } },
        ],
      })
    },
    { dir, narration: NARRATION },
  )
  await h.waitFor(PLAYER, (data) => data.slide === '1')
  await h.page.waitForTimeout(200)
}

async function deviceSwitchGeometry(h: Harness) {
  const raw = await h.page.locator(PLAYER).evaluate((player) => {
    const root = player.shadowRoot as ShadowRoot
    const rect = (element: Element | null | undefined) => {
      if (!element) return null
      const box = element.getBoundingClientRect()
      return { top: box.top, right: box.right, bottom: box.bottom, left: box.left, width: box.width, height: box.height }
    }
    const control = (selector: string) => rect(root.querySelector(selector)?.shadowRoot?.querySelector('button'))
    return {
      device: rect(root.querySelector('segnavia-device')),
      time: rect(root.querySelector('.start segnavia-time')),
      transport: rect(root.querySelector('.center')),
      player: rect(player),
      previous: control('segnavia-step[to="previous"]'),
      play: control('segnavia-play'),
      next: control('segnavia-step[to="next"]'),
      end: [...root.querySelectorAll('.end-controls > *')].map((element) => rect(element.shadowRoot?.querySelector('button'))),
    }
  })
  if (!raw.device || !raw.time || !raw.transport || !raw.player || !raw.play) throw new Error('The player device geometry is incomplete.')
  const device = raw.device
  const controls = [
    { name: 'Previous', box: raw.previous },
    { name: 'Play', box: raw.play },
    { name: 'Next', box: raw.next },
    ...raw.end.map((box, index) => ({ name: `end-${index + 1}`, box })),
  ].filter((entry): entry is { name: string; box: Box } => visibleBox(entry.box))
  const overlaps = controls.filter(({ box }) => boxesOverlap(device, box)).map(({ name }) => name)
  if (boxesOverlap(raw.time, raw.transport)) overlaps.push('time∩transport')
  return {
    ...raw,
    overlaps,
    insidePlayer: raw.device.left >= raw.player.left - 0.5 && raw.device.right <= raw.player.right + 0.5,
    belowTransport: raw.device.top >= raw.transport.bottom - 0.5,
    sameRowAsPlay: raw.device.top < raw.play.bottom && raw.device.bottom > raw.play.top,
  }
}

export async function verifyCompactPlayerDeviceSwitch(h: Harness) {
  const { page, check } = h
  await page.setViewportSize({ width: 390, height: 852 })
  await page.goto(h.url('layout-contain.html'))
  await h.waitFor(PLAYER, (data) => data.slide === '1')
  await mountDevicePlayer(h)
  let devices = await deviceSwitchGeometry(h)
  check('390px device switch does not overlap the transport, end controls, or time', devices.overlaps.length === 0, JSON.stringify(devices))
  check('390px device switch is below the transport row and inside the player', devices.belowTransport && devices.insidePlayer, JSON.stringify(devices))

  await mountDevicePlayer(h, 'rtl')
  devices = await deviceSwitchGeometry(h)
  check('390px RTL device switch does not overlap the transport, end controls, or time', devices.overlaps.length === 0, JSON.stringify(devices))
  check('390px RTL device switch is below the transport row and inside the player', devices.belowTransport && devices.insidePlayer, JSON.stringify(devices))

  await page.setViewportSize({ width: 800, height: 852 })
  await mountDevicePlayer(h)
  devices = await deviceSwitchGeometry(h)
  check('800px device switch stays on the same row as Play', devices.sameRowAsPlay, JSON.stringify(devices))
}
