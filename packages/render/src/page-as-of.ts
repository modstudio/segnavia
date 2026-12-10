import type { AsOf } from '@segnavia/format'
import { type AsOfInputs, type EstablishedPageDay, resolveDayContextsFor } from '@segnavia/html'
import type { RenderOptions } from './options.ts'

type RenderDayInputs = Pick<RenderOptions, 'slots'> & AsOfInputs

export async function resolveRenderDayContexts(
  records: readonly { asOf?: AsOf | undefined }[],
  options: RenderDayInputs,
  signal: AbortSignal,
) {
  const { moment, anchors, asOf } = options
  const resolvedAsOf =
    asOf === undefined
      ? undefined
      : {
          ...(asOf.zone === undefined ? {} : { zone: asOf.zone }),
          ...(asOf.report === undefined ? {} : { report: asOf.report }),
        }
  const dayOptions: AsOfInputs = {
    ...(moment === undefined ? {} : { moment }),
    ...(anchors === undefined ? {} : { anchors }),
    ...(resolvedAsOf === undefined ? {} : { asOf: resolvedAsOf }),
  }
  return resolveDayContextsFor(
    records.map((record) => (record.asOf === undefined ? {} : { asOf: record.asOf })),
    dayOptions,
    options.slots,
    signal,
  )
}

export async function resolveRenderDayContext(
  record: { asOf?: AsOf | undefined },
  options: RenderDayInputs,
  signal: AbortSignal,
): Promise<EstablishedPageDay> {
  const contexts = await resolveRenderDayContexts([record], options, signal)
  const established = contexts.pages[0]
  if (!established) throw new RangeError('A render day could not be established for the record.')
  return established
}
