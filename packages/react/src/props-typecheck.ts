import type { BookProps, PaperProps } from './props.ts'

type Assert<T extends true> = T
type EventParameter<T> = T extends (event: infer E) => void ? E : never
type ExactEvent<T, Expected> = [T] extends [Expected] ? ([Expected] extends [T] ? true : false) : false
type _BookErrorIsExactlyErrorEvent = Assert<ExactEvent<EventParameter<NonNullable<BookProps['onError']>>, ErrorEvent>>
type _PaperChangeIsExactlyEvent = Assert<ExactEvent<EventParameter<NonNullable<PaperProps['onChange']>>, Event>>

const propsTypecheck: (_BookErrorIsExactlyErrorEvent extends true ? true : never) &
  (_PaperChangeIsExactlyEvent extends true ? true : never) = true
void propsTypecheck
