// Window presentation and caption geometry.

import type { Deck } from '@segnavia/format'
import type { Harness } from './harness.ts'

const PLAYER = 'segnavia-player'

export async function verifyWindowPresentation(h: Harness) {
  const { page, check } = h
  await seekToCaptionStates(h)
  const normalCaption = await captionGeometry(h)
  const beforePresentation = await page.locator(PLAYER).evaluate((player) => {
    const rect = player.getBoundingClientRect()
    return {
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      position: getComputedStyle(player).position,
      overflow: document.body.style.overflow,
    }
  })
  await page.locator(`${PLAYER} segnavia-stage`).focus()
  await page.keyboard.press('f')
  const presented = await page.locator(PLAYER).evaluate((player) => {
    const rect = player.getBoundingClientRect()
    return {
      marked: player.hasAttribute('data-presenting'),
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      viewportWidth: innerWidth,
      viewportHeight: innerHeight,
      position: getComputedStyle(player).position,
      zIndex: getComputedStyle(player).zIndex,
      overflow: document.body.style.overflow,
    }
  })
  check(
    'f enters window presentation by default and covers the viewport',
    presented.marked &&
      presented.x === 0 &&
      presented.y === 0 &&
      presented.width === presented.viewportWidth &&
      presented.height === presented.viewportHeight &&
      presented.position === 'fixed' &&
      presented.zIndex === '2147483647' &&
      presented.overflow === 'hidden',
    JSON.stringify(presented),
  )
  await page.waitForTimeout(200)
  const presentedCaption = await captionGeometry(h)
  check(
    'presentation keeps the caption font size unchanged',
    presentedCaption.fontSize === normalCaption.fontSize,
    `${normalCaption.fontSize}px -> ${presentedCaption.fontSize}px`,
  )
  await page.keyboard.press('Escape')
  const restored = await page.locator(PLAYER).evaluate((player) => {
    const rect = player.getBoundingClientRect()
    return {
      marked: player.hasAttribute('data-presenting'),
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      position: getComputedStyle(player).position,
      overflow: document.body.style.overflow,
    }
  })
  check(
    'Escape leaves window presentation and restores its geometry',
    !restored.marked && JSON.stringify(restored) === JSON.stringify({ marked: false, ...beforePresentation }),
    JSON.stringify({ beforePresentation, restored }),
  )
  await page.waitForTimeout(200)
  const restoredCaption = await captionGeometry(h)
  check(
    'Escape restores the caption geometry',
    JSON.stringify(restoredCaption) === JSON.stringify(normalCaption),
    JSON.stringify({ normalCaption, restoredCaption }),
  )

  await page.locator(`${PLAYER} segnavia-stage`).focus()
  await page.keyboard.press('f')
  await page.locator(PLAYER).evaluate((player) => player.setAttribute('presentation', 'off'))
  const disabled = await presentationState(h)
  check(
    'changing window presentation to off exits before hiding the control',
    !disabled.presenting && !disabled.marked && disabled.overflow !== 'hidden' && disabled.controlHidden,
    JSON.stringify(disabled),
  )

  await page.locator(PLAYER).evaluate((player) => player.setAttribute('presentation', 'window'))
  await page.locator(`${PLAYER} segnavia-stage`).focus()
  await page.keyboard.press('f')
  await page.locator(PLAYER).evaluate((player) => player.setAttribute('presentation', 'native'))
  const native = await presentationState(h)
  check(
    'changing window presentation to native exits before changing control mode',
    !native.presenting && !native.marked && native.overflow !== 'hidden' && native.controlMode === 'native',
    JSON.stringify(native),
  )
  await page.locator(PLAYER).evaluate((player) => player.removeAttribute('presentation'))
}

async function presentationState(h: Harness) {
  return h.page.locator(PLAYER).evaluate((player: HTMLElement & { controller: { state: { presenting: boolean } } }) => {
    const control = player.shadowRoot?.querySelector('segnavia-fullscreen') as HTMLElement
    return {
      presenting: player.controller.state.presenting,
      marked: player.hasAttribute('data-presenting'),
      overflow: document.body.style.overflow,
      controlHidden: control.hidden,
      controlMode: control.getAttribute('mode'),
    }
  })
}

async function seekToCaptionStates(h: Harness) {
  await h.page
    .locator(PLAYER)
    .evaluate(async (player: HTMLElement & { controller: { state: { deck: Deck }; seek(ms: number): Promise<void> } }) => {
      const { controller } = player
      const deck = controller.state.deck
      const index = deck.slides.findIndex((slide) => slide.narration?.kind !== 'text' && (slide.narration?.words.length ?? 0) > 3)
      const slide = deck.slides[index]
      const narration = slide?.narration
      const word = narration?.kind !== 'text' ? narration?.words[2] : undefined
      if (!narration || !word) throw new Error('The continuous deck needs a narrated slide with four words.')
      const startMs = deck.slides.slice(0, index).reduce((total, item) => {
        if (item.narration?.kind === 'text') throw new Error('The presentation fixture expects voiced narration before the caption slide.')
        if (item.narration) return total + (item.beforeMs ?? 0) + item.narration.durationMs + (item.afterMs ?? 0)
        return total + (item.holdMs ?? 0)
      }, 0)
      await controller.seek(startMs + (slide.beforeMs ?? 0) + word.startMs)
    })
  await h.waitFor(PLAYER, (data) => Number(data.word) >= 2)
  await h.page.waitForTimeout(200)
}

async function captionGeometry(h: Harness) {
  return h.page.locator(PLAYER).evaluate((player) => {
    const caption = player.shadowRoot?.querySelector('segnavia-caption') as HTMLElement
    const captionRoot = caption.shadowRoot as ShadowRoot
    const line = captionRoot.querySelector('.line') as HTMLElement
    const box = line.getBoundingClientRect()
    return {
      fontSize: Number.parseFloat(getComputedStyle(caption).fontSize),
      width: box.width,
      height: box.height,
    }
  })
}
