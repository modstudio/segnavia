export type AdviceFor = 'author' | 'host'

export interface RefusalCause {
  code: string
  subject?: string | undefined
  message: string
  adviceFor?: AdviceFor | undefined
}

export interface RefusalOptions {
  subject?: string | undefined
  refusals?: readonly RefusalCause[] | undefined
  cause?: unknown | undefined
}

export class Refusal extends Error {
  override name = 'Refusal'
  readonly code: string
  readonly subject: string | undefined
  readonly refusals: readonly RefusalCause[]

  constructor(code: string, message: string, options: RefusalOptions = {}) {
    super(message, { cause: options.cause })
    this.code = code
    this.subject = options.subject
    this.refusals = options.refusals ?? []
  }
}
