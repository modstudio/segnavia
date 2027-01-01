interface ReportingDocument {
  dispatchEvent(event: CustomEvent<unknown>): void
  documentElement: { setAttribute(name: string, value: string): void }
  querySelectorAll(): { getAttribute(): string }[]
}

interface ComposerReports {
  document: ReportingDocument
  posted: unknown[]
  attributes: Record<string, string>
}

/** The parts of a document a composer's preflight uses, with what it reports and the attributes it sets. */
export function composerReports(marked: readonly string[] = []): ComposerReports {
  const posted: unknown[] = []
  const attributes: Record<string, string> = {}
  const document: ReportingDocument = {
    dispatchEvent: (event) => {
      posted.push(event.detail)
    },
    documentElement: {
      setAttribute: (name, value) => {
        attributes[name] = value
      },
    },
    querySelectorAll: () => marked.map((mark) => ({ getAttribute: () => mark })),
  }
  return { document, posted, attributes }
}
