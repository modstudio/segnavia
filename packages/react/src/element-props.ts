import type { HTMLAttributes, ReactNode } from 'react'

export type ElementProps<E> = Omit<HTMLAttributes<E>, 'children'> & { children?: ReactNode }
export type CustomEventProp<D = unknown> = (event: CustomEvent<D>) => void
export type ErrorEventProp = (event: ErrorEvent) => void
