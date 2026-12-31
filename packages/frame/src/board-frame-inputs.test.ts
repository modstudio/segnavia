import { expect, test } from 'bun:test'
import type { Board, OriginApproval } from '@segnavia/format'
import type { BoardFrameInputs, FrameInputsTarget } from './board-frame-inputs.ts'

test('rebuilds frame inputs when origins change and clears them with undefined', async () => {
  const previousHTMLElement = Object.getOwnPropertyDescriptor(globalThis, 'HTMLElement')
  Object.defineProperty(globalThis, 'HTMLElement', { configurable: true, value: class extends EventTarget {} })
  try {
    const { applyFrameInputs, BoardFrameInputsElement } = await import('./board-frame-inputs.ts')
    class TestFrameInputsElement extends BoardFrameInputsElement {
      changes: BoardFrameInputs[] = []

      get inputs(): BoardFrameInputs {
        return this.frameInputs
      }
      get selection(): readonly string[] {
        return []
      }

      set selection(_value: readonly string[]) {}

      protected acceptBoardInput(_board: Board | null): void {}

      protected frameInputsChanged(): void {
        this.changes.push(this.frameInputs)
      }

      live = [{ followLinks: { protocols: ['https:'] } }, { followLinks: undefined }]

      protected override liveFrames() {
        return this.live
      }
    }

    const element = new TestFrameInputsElement()
    const initial = element.inputs
    const approvals: OriginApproval[] = [{ origin: 'https://images.example', kinds: ['image'] }]
    element.origins = approvals

    expect(element.inputs).not.toBe(initial)
    expect(element.changes).toEqual([element.inputs])
    expect(element.origins).toEqual(approvals)
    expect(element.origins).not.toBe(approvals)

    approvals.push({ origin: 'https://fonts.example', kinds: ['font'] })
    expect(element.origins).toEqual([{ origin: 'https://images.example', kinds: ['image'] }])

    element.origins = undefined
    expect(element.origins).toEqual([])
    element.forms = 'refuse'
    expect(element.inputs.forms).toBe('refuse')
    const followLinks = { protocols: ['https:'] }
    element.followLinks = followLinks
    expect(element.inputs.followLinks).toEqual(followLinks)
    const { changes, inputs } = element
    const before = changes.length
    const changed = { protocols: ['mailto:'] }
    element.followLinks = changed
    expect(changes).toHaveLength(before)
    expect(element.inputs).toBe(inputs)
    expect(element.inputs.followLinks).toEqual(changed)
    expect(element.live).toEqual([{ followLinks: changed }, { followLinks: undefined }])
    const cover: FrameInputsTarget = {
      motifs: undefined,
      fonts: undefined,
      placements: undefined,
      pageWidths: undefined,
      origins: [],
      anchors: undefined,
      asOf: undefined,
      moment: undefined,
    }
    applyFrameInputs(cover, element.inputs)
    expect(cover).not.toHaveProperty('followLinks')
    element.followLinks = undefined
    expect(element.inputs.followLinks).toBeUndefined()
  } finally {
    if (previousHTMLElement) Object.defineProperty(globalThis, 'HTMLElement', previousHTMLElement)
    else Reflect.deleteProperty(globalThis, 'HTMLElement')
  }
})
