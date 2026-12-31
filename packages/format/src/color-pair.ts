import type { z } from 'zod'
import { closedObject } from './closed-object.ts'
import { StyleName } from './style-values.ts'

/** A text color and the background it is read on, each naming a color token. */
export const ColorPair = closedObject({ text: StyleName, background: StyleName })
export type ColorPair = z.infer<typeof ColorPair>
