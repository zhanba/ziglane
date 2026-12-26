import { type Condition, normalizePattern } from './patterns'

export const listLimit = 1024 * 1024
export const maxEntries = 20000

export function listUrl(value: string) {
  try {
    const url = new URL(value)
    if (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.hostname.includes('*') &&
      !url.hash
    )
      return url
  } catch {}
}

export interface ListEntry {
  type: Condition
  pattern: string
  exclude: boolean
}

function makeEntry(type: Condition, input: string, exclude: boolean): ListEntry | undefined {
  const pattern = normalizePattern(type, input)
  if (pattern) return { type, pattern, exclude }
}

function parseEntry(text: string) {
  const exclude = text.startsWith('!')
  const value = exclude ? text.slice(1).trim() : text
  const suffix = value.replace(/^\*?\./, '')
  return makeEntry(/[*?]/.test(suffix) ? 'host' : 'domain', suffix, exclude)
}

export function parseList(input: string) {
  if (input.length > listLimit || new TextEncoder().encode(input).length > listLimit)
    throw new Error('Rule lists can be up to 1 MB.')
  const text = input.trim()
  if (/<(!doctype|html|body|script)\b/i.test(text))
    throw new Error('This URL returned a web page. Enter the URL of the raw list.')
  const skipped: number[] = []
  const entries: ListEntry[] = []
  const exceptions: ListEntry[] = []
  for (const [i, raw] of text.split(/\r\n?|\n/).entries()) {
    const line = raw.trim()
    if (!line || /^[#;]/.test(line)) continue
    const entry = parseEntry(line)
    if (!entry) skipped.push(i + 1)
    else if (entry.exclude) exceptions.push(entry)
    else entries.push(entry)
    if (exceptions.length + entries.length > maxEntries)
      throw new Error('Each list can contain up to 20,000 rules.')
  }
  return { entries: exceptions.concat(entries), skipped, text }
}

// The sign represents an exception. Absolute values preserve list order even
// when lookups are served by the fast path for domain suffixes.
export interface ListIndex {
  target: string
  domains: Record<string, number>
  other: [number, Condition, string][]
}

export function indexList(list: { text: string; target: string }): ListIndex {
  const index: ListIndex = { target: list.target, domains: {}, other: [] }
  const { entries } = parseList(list.text)
  for (const [i, { pattern, type, exclude }] of entries.entries()) {
    const rank = exclude ? -i - 1 : i + 1
    const key = `$${pattern.replace(/^\[|\]$/g, '')}`
    if (type === 'domain') index.domains[key] ??= rank
    else index.other.push([rank, type, pattern])
  }
  return index
}
