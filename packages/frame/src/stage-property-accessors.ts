import type { OriginApproval } from '@segnavia/format'
import type { LinkPolicy } from '@segnavia/html'
import type { BrandsOptions } from './brands.ts'
import type { FormsOption } from './bridge.ts'
import { defineEditionPropertyAccessor } from './edition-property.ts'
import { defineElementPropertyAccessors, defineStylesheetPropertyAccessors } from './element-property-accessors.ts'
import { defineFollowLinksProperty } from './follow-links-property.ts'
import type { PoolOptions } from './frame-pool-options.ts'
import { defaultFrameTitle, type FrameTitle } from './frame-title.ts'
import type { ServeFrame } from './frame-write.ts'

export interface StagePropertyValues {
  // Styles applied inside every slide, such as a host's house style.
  css: string
  cspExtra: string
  forms: FormsOption | undefined
  origins: Iterable<OriginApproval>
  bridgeReadyTimeoutMs: number
  frameTitle: FrameTitle
  brands: BrandsOptions | undefined
  serveFrame: ServeFrame | undefined
  followLinks: LinkPolicy | undefined
}

interface StageFrameOwner {
  forms: FormsOption | undefined
  serveFrame: ServeFrame | undefined
  followLinks: LinkPolicy | undefined
}

/** A stage's own frame options win over its controller's. */
export function stageFrameOptions(
  stage: StageFrameOwner,
  controller: StageFrameOwner | null,
): Pick<PoolOptions, 'forms' | 'serveFrame' | 'reportLinks'> {
  return {
    forms: stage.forms ?? controller?.forms,
    serveFrame: stage.serveFrame ?? controller?.serveFrame,
    reportLinks: (stage.followLinks ?? controller?.followLinks) !== undefined,
  }
}

export function defineStagePropertyAccessors<T extends object>(
  prototype: T,
  changed: (host: T) => void,
  originsChanged: (host: T) => void,
): void {
  defineEditionPropertyAccessor(prototype)
  defineStylesheetPropertyAccessors(prototype, ['css', 'cspExtra'])
  defineStylesheetPropertyAccessors(prototype, ['origins'], (host) => originsChanged(host as T))
  defineStylesheetPropertyAccessors(prototype, ['forms'], (host) => changed(host as T))
  defineElementPropertyAccessors(prototype, () => ({
    bridgeReadyTimeoutMs: 10_000,
    frameTitle: defaultFrameTitle,
    brands: undefined,
  }))
  defineElementPropertyAccessors(
    prototype,
    () => ({ serveFrame: undefined as ServeFrame | undefined }),
    (host) => changed(host as T),
  )
  defineFollowLinksProperty(prototype, (host, reportingChanged) => {
    if (reportingChanged) changed(host)
  })
}
