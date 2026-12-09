import { describe, expect, test } from 'bun:test'
import { diagramProviderScript } from './script.ts'

describe('diagram drawing runtime', () => {
  test('is valid JavaScript after the bundle and adapter are assembled', () => {
    const transpiler = new Bun.Transpiler({ loader: 'js' })
    expect(() => transpiler.transformSync(diagramProviderScript)).not.toThrow()
    expect(transpiler.scan(diagramProviderScript)).toMatchObject({ imports: [], exports: [] })
  })
})
