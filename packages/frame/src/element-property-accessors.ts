import type { OriginApproval } from '@segnavia/format'
import type { FormsOption } from './bridge.ts'
import { originPolicy } from './content-value.ts'

export type ElementPropertyChanged = (element: object, property: string) => void

export function defineElementPropertyAccessors<T extends object>(prototype: object, defaults: () => T, changed?: ElementPropertyChanged): void {
  const values = new WeakMap<object, T>()
  const valueFor = (element: object) => {
    const current = values.get(element)
    if (current) return current
    const created = defaults()
    values.set(element, created)
    return created
  }
  for (const name of Object.keys(defaults()) as (keyof T)[]) {
    Object.defineProperty(prototype, name, {
      configurable: true,
      enumerable: false,
      get(this: object) {
        return valueFor(this)[name]
      },
      set(this: object, value: T[typeof name]) {
        const current = valueFor(this)
        const stored = (name === 'origins' && value !== undefined ? [...(value as Iterable<unknown>)] : value) as T[typeof name]
        const equal =
          name === 'origins'
            ? originPolicy(current[name] as Iterable<OriginApproval> | undefined, true) === originPolicy(stored as Iterable<OriginApproval> | undefined, true)
            : Object.is(current[name], stored)
        current[name] = stored
        if (equal) return
        changed?.(this, String(name))
      },
    })
  }
}

interface StylesheetPropertyValues {
  css: string
  cspExtra: string
  forms: FormsOption | undefined
  origins: Iterable<OriginApproval>
}

export function defineStylesheetPropertyAccessors(
  prototype: object,
  properties: readonly (keyof StylesheetPropertyValues)[] = ['css', 'cspExtra', 'forms', 'origins'],
  changed?: ElementPropertyChanged,
): void {
  defineElementPropertyAccessors(
    prototype,
    () => {
      const defaults: StylesheetPropertyValues = { css: '', cspExtra: '', forms: undefined, origins: [] }
      return Object.fromEntries(properties.map((name) => [name, defaults[name]])) as Partial<StylesheetPropertyValues>
    },
    changed,
  )
}
