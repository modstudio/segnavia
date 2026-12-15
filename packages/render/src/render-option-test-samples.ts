export function bookPdfDataSample(shared: Record<string, unknown>, plan: unknown): Record<string, unknown> {
  return {
    ...shared,
    preflight: { profile: 'strict' },
    protection: { ownerPassword: 'owner', permissions: { print: 'low' } },
    watermark: { text: 'Draft', opacity: 0.5 },
    plan,
    breaks: ['chapter-2'],
    chunks: 'parts',
  }
}
