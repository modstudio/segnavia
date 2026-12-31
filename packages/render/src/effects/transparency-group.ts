import { PDFDict, PDFName } from 'pdf-lib'
import { nameOf } from '../press/pdf-objects.ts'

/** Declares the RGB color space on a transparency group that names none, and reports whether it did. */
export function rewriteTransparencyGroupColorSpace(owner: PDFDict): boolean {
  const group = owner.lookupMaybe(PDFName.of('Group'), PDFDict)
  if (!group || nameOf(group.get(PDFName.of('S'))) !== 'Transparency' || group.has(PDFName.of('CS'))) return false
  // Chromium paints these groups in RGB; declaring that space prevents readers from choosing a device-dependent fallback that changes their color.
  group.set(PDFName.of('CS'), PDFName.of('DeviceRGB'))
  return true
}
