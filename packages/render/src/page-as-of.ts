import type { AsOf } from '@segnavia/format'
import { type AsOfInputs, type EstablishedPageDay, resolveDayContextsFor } from '@segnavia/html'
import type { RenderOptions } from './options.ts'

interface RenderDayInputs {
  moment?: number | undefined
  anchors?: AsOfInputs['anchors'] | undefined
  asOf?: AsOfInputs['asOf'] | undefined
}

export async function resolveRenderDayContexts(
  records: readonly { asOf?: AsOf | undefined }[],
  options: RenderOptions & RenderDayInputs,
  signal: AbortSignal,
) {
  const { moment, anchors, asOf, ...renderOptions } = options
  const dayOptions: RenderOptions & AsOfInputs = {
    ...renderOptions,
    ...(moment === undefined ? {} : { moment }),
    ...(anchors === undefined ? {} : { anchors }),
    ...(asOf === undefined ? {} : { asOf }),
  }
  return resolveDayContextsFor(
    records.map((record) => (record.asOf === undefined ? {} : { asOf: record.asOf })),
    dayOptions,
    dayOptions.slots,
    signal,
  )
}

export async function resolveRenderDayContext(
  record: { asOf?: AsOf | undefined },
  options: RenderOptions & RenderDayInputs,
  signal: AbortSignal,
): Promise<EstablishedPageDay> {
  const contexts = await resolveRenderDayContexts([record], options, signal)
  const established = contexts.pages[0]
  if (!established) throw new RangeError('A render day could not be established for the record.')
  return established
}
