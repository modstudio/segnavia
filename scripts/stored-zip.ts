// An uncompressed ZIP package, enough for the IDML scripts and tests that build their input.
function join(parts: Uint8Array[]): Uint8Array {
  const size = parts.reduce((total, part) => total + part.byteLength, 0)
  const output = new Uint8Array(size)
  let offset = 0
  for (const part of parts) {
    output.set(part, offset)
    offset += part.byteLength
  }
  return output
}

function record(size: number): { bytes: Uint8Array; view: DataView } {
  const bytes = new Uint8Array(size)
  return { bytes, view: new DataView(bytes.buffer) }
}

export function storedZip(entries: { name: string; content: string }[]): Uint8Array {
  const encoder = new TextEncoder()
  const locals: Uint8Array[] = []
  const central: Uint8Array[] = []
  let offset = 0
  for (const entry of entries) {
    const name = encoder.encode(entry.name)
    const content = encoder.encode(entry.content)
    const local = record(30 + name.length + content.length)
    local.view.setUint32(0, 0x0403_4b50, true)
    local.view.setUint16(4, 20, true)
    local.view.setUint32(18, content.length, true)
    local.view.setUint32(22, content.length, true)
    local.view.setUint16(26, name.length, true)
    local.bytes.set(name, 30)
    local.bytes.set(content, 30 + name.length)
    locals.push(local.bytes)
    const directory = record(46 + name.length)
    directory.view.setUint32(0, 0x0201_4b50, true)
    directory.view.setUint16(4, 20, true)
    directory.view.setUint16(6, 20, true)
    directory.view.setUint32(20, content.length, true)
    directory.view.setUint32(24, content.length, true)
    directory.view.setUint16(28, name.length, true)
    directory.view.setUint32(42, offset, true)
    directory.bytes.set(name, 46)
    central.push(directory.bytes)
    offset += local.bytes.length
  }
  const directory = join(central)
  const end = record(22)
  end.view.setUint32(0, 0x0605_4b50, true)
  end.view.setUint16(8, entries.length, true)
  end.view.setUint16(10, entries.length, true)
  end.view.setUint32(12, directory.length, true)
  end.view.setUint32(16, offset, true)
  return join([...locals, directory, end.bytes])
}
