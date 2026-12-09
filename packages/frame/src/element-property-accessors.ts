import type { OriginApproval } from '@segnavia/format'
import type { FormsOption } from './bridge.ts'
import { originsKey } from './content-value.ts'

export type ElementPropertyChanged = (element: object, property: string) => void
interface ElementPropertyModel<Value> {
  key?: (value: Value) => unknown
  store?: (value: Value) => Value
}
type ElementPropertyModels<T> = Partial<{ [Name in keyof T]: ElementPropertyModel<T[Name]> }>

export function defineElementPropertyAccessors<T extends object>(
  prototype: object,
  defaults: () => T,
  changed?: ElementPropertyChanged,
  models: ElementPropertyModels<T> = {},
): void {
  const values = new WeakMap<object, T>()
  const keys = new WeakMap<object, Partial<Record<keyof T, unknown>>>()
  const valueFor = (element: object) => {
    const current = values.get(element)
    if (current) return current
    const created = defaults()
    values.set(element, created)
    keys.set(
      element,
      Object.fromEntries(
        (Object.keys(created) as (keyof T)[]).map((name) => [name, models[name]?.key?.(created[name]) ?? created[name]]),
      ) as Partial<Record<keyof T, unknown>>,
    )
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
        const model = models[name]
        const key = model?.key?.(value) ?? value
        const currentKeys = keys.get(this) as Partial<Record<keyof T, unknown>>
        if (Object.is(currentKeys[name], key)) return
        current[name] = model?.store?.(value) ?? value
        currentKeys[name] = key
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
    {
      origins: {
        key: originsKey,
        store: (origins) => (origins === undefined ? origins : [...origins]),
      },
    },
  )
}
