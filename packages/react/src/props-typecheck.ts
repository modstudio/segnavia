import type { BookProps, PaperProps } from './props.ts'

type Assert<T extends true> = T
type EventParameter<T> = T extends (event: infer E) => void ? E : never
type ExactEvent<T, Expected> = [T] extends [Expected] ? ([Expected] extends [T] ? true : false) : false
export type _BookErrorIsExactlyErrorEvent = Assert<ExactEvent<EventParameter<NonNullable<BookProps['onError']>>, ErrorEvent>>
export type _PaperChangeIsExactlyEvent = Assert<ExactEvent<EventParameter<NonNullable<PaperProps['onChange']>>, Event>>
