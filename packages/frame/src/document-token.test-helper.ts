/** The tokens the bridges in some markup send, whether the markup holds a document or an escaped `srcdoc`. */
export function tokensIn(html: string): string[] {
  return [...html.matchAll(/sent\.token=(?:"|&quot;)([0-9a-f]+)(?:"|&quot;)/g)].flatMap((match) => match[1] ?? [])
}

/** A message as the document itself would send it. */
export function sentBy(html: string, message: object): object {
  const [token] = tokensIn(html)
  return token === undefined ? message : { ...message, token }
}
