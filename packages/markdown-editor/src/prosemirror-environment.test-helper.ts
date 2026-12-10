export {}

// ProseMirror reads this property while its browser module is evaluated. Other
// test files can leave a partial document stub in the shared Bun process.
const documentValue: unknown = Object.getOwnPropertyDescriptor(globalThis, 'document')?.value
if (documentValue !== null && typeof documentValue === 'object') {
  const documentElement: unknown = 'documentElement' in documentValue ? documentValue.documentElement : undefined
  const style: unknown =
    documentElement !== null && typeof documentElement === 'object' && 'style' in documentElement ? documentElement.style : undefined
  if (typeof style !== 'object' || style === null) {
    if (documentElement !== null && typeof documentElement === 'object') {
      Object.defineProperty(documentElement, 'style', { configurable: true, value: {} })
    } else {
      Object.defineProperty(documentValue, 'documentElement', { configurable: true, value: { style: {} } })
    }
  }
}
