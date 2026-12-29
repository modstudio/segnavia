import { z } from 'zod'
import { closedObject } from './closed-object.ts'
import { refineLibraryNames } from './library-names.ts'

const Delivery = closedObject({
  name: z.string().regex(/^\S+$/, 'give the delivery one name without spaces'),
  labels: z
    .record(z.string().min(1), z.string().regex(/\S/, 'provide label text for this language'))
    .refine((labels) => Object.keys(labels).length > 0, 'provide at least one language label for this delivery'),
})

export const Deliveries = z.array(Delivery).superRefine((entries, ctx) => {
  refineLibraryNames('delivery', entries, ctx)
})
