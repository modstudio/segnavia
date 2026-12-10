import type { AsOfDay } from './as-of.ts'

export function carryMoment(key: 'hostMoment', moment: number | undefined): { hostMoment?: number }
export function carryMoment(key: 'moment', moment: number | undefined): { moment?: number }
export function carryMoment(key: 'hostMoment' | 'moment', moment: number | undefined): { hostMoment?: number; moment?: number } {
  if (moment === undefined) return {}
  return key === 'hostMoment' ? { hostMoment: moment } : { moment }
}

/** A fixed day is a date the author chose, so it never carries the host's moment; any other resolved day carries it when supplied. */
export function dayWithHostMoment(day: AsOfDay, hostMoment: number | undefined): AsOfDay {
  return day.kind === 'fixed' ? day : { ...day, ...carryMoment('moment', hostMoment) }
}
