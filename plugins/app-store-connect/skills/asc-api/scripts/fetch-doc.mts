#!/usr/bin/env node
// Prints one App Store Connect API (or Xcode) documentation page as plain text,
// read from Apple's machine-readable docs JSON. The HTML pages are rendered by
// JavaScript, so fetching them returns an empty shell.
//
// Usage:
//   node fetch-doc.mts <page>
//   node fetch-doc.mts ciworkflow/attributes-data.dictionary
//   node fetch-doc.mts get-v1-ciproducts-_id_-workflows
//   node fetch-doc.mts xcode/environment-variable-reference
//   node fetch-doc.mts https://developer.apple.com/documentation/appstoreconnectapi/ciaction
//
// A bare page is looked up under appstoreconnectapi/. Prefix another framework
// (xcode/, appstoreconnectapi/) or pass a full developer.apple.com URL.
// Requires Node 22.18+ (runs TypeScript directly).

type Token = { kind?: string; text?: string; identifier?: string }
type Inline = { type?: string; text?: string; code?: string; identifier?: string; inlineContent?: Inline[] }
type Block = {
  type?: string
  inlineContent?: Inline[]
  items?: { content?: Block[]; term?: { inlineContent?: Inline[] }; definition?: { content?: Block[] } }[]
  content?: Block[]
  code?: string[]
  level?: number
  text?: string
  header?: string
  rows?: Block[][][]
}
type Attribute = { kind?: string; values?: string[]; value?: string; title?: string }
type Item = {
  name?: string
  required?: boolean
  type?: Token[]
  attributes?: Attribute[]
  content?: Block[]
  status?: number
  reason?: string
}
type Section = {
  kind: string
  title?: string
  source?: string
  items?: Item[]
  values?: { name?: string; content?: Block[] }[]
  tokens?: Token[]
  content?: Block[]
}
type Reference = { title?: string; url?: string; abstract?: Inline[] }
type Page = {
  metadata?: { title?: string; roleHeading?: string; platforms?: { introducedAt?: string; deprecated?: boolean }[] }
  abstract?: Inline[]
  primaryContentSections?: Section[]
  topicSections?: { title?: string; identifiers?: string[] }[]
  seeAlsoSections?: { title?: string; identifiers?: string[] }[]
  references?: Record<string, Reference>
}

const DOCS_JSON = 'https://developer.apple.com/tutorials/data/documentation/'
const FRAMEWORKS = ['appstoreconnectapi/', 'xcode/']

function pagePath(argument: string): string {
  const trimmed = argument
    .replace(/^https?:\/\/developer\.apple\.com\/(tutorials\/data\/)?documentation\//, '')
    .replace(/\.json$/, '')
    .replace(/^\/+|\/+$/g, '')
    .toLowerCase()
  return FRAMEWORKS.some((framework) => trimmed.startsWith(framework)) ? trimmed : `appstoreconnectapi/${trimmed}`
}

const tokens = (list: Token[] | undefined) => (list ?? []).map((token) => token.text ?? '').join('')

function inline(list: Inline[] | undefined, references: Record<string, Reference>): string {
  return (list ?? [])
    .map((part) => {
      if (part.type === 'codeVoice') return `\`${part.code ?? ''}\``
      if (part.type === 'reference' && part.identifier) return references[part.identifier]?.title ?? part.identifier
      if (part.inlineContent) return inline(part.inlineContent, references)
      return part.text ?? ''
    })
    .join('')
}

function blocks(list: Block[] | undefined, references: Record<string, Reference>, indent = ''): string[] {
  const lines: string[] = []
  for (const block of list ?? []) {
    if (block.type === 'heading') lines.push('', `${'#'.repeat((block.level ?? 2) + 1)} ${block.text ?? ''}`)
    else if (block.type === 'codeListing') lines.push('```', ...(block.code ?? []), '```')
    else if (block.type === 'unorderedList' || block.type === 'orderedList') {
      for (const item of block.items ?? []) lines.push(`${indent}- ${blocks(item.content, references, `${indent}  `).join(' ').trim()}`)
    } else if (block.type === 'termList') {
      for (const item of block.items ?? []) {
        const term = inline(item.term?.inlineContent, references)
        lines.push(`${indent}- ${term}: ${blocks(item.definition?.content, references).join(' ').trim()}`)
      }
    } else if (block.type === 'aside') lines.push(`> ${blocks(block.content, references).join(' ').trim()}`)
    else if (block.type === 'table') {
      for (const row of block.rows ?? []) lines.push(`| ${row.map((cell) => blocks(cell, references).join(' ').trim()).join(' | ')} |`)
    } else if (block.inlineContent) lines.push(`${indent}${inline(block.inlineContent, references)}`)
  }
  return lines
}

function slugOf(reference: Reference | undefined): string {
  return (reference?.url ?? '').replace(/^\/documentation\//, '')
}

function describeItem(item: Item, references: Record<string, Reference>): string {
  const type = tokens(item.type)
  const notes = (item.attributes ?? []).flatMap((attribute) => {
    if (attribute.kind === 'allowedValues') return [`one of: ${(attribute.values ?? []).join(', ')}`]
    if (attribute.kind === 'maximum') return [`max ${attribute.value}`]
    if (attribute.kind === 'minimum') return [`min ${attribute.value}`]
    if (attribute.kind === 'default') return [`default ${attribute.value}`]
    return attribute.title || attribute.value ? [`${attribute.title ?? attribute.kind}: ${attribute.value ?? ''}`] : []
  })
  const description = blocks(item.content, references).join(' ').trim()
  const head = item.status ? `${item.status} ${item.reason ?? ''}` : `${item.name}${item.required ? ' (required)' : ''}`
  return [`- ${head}: ${type}`, description && `  ${description}`, notes.length > 0 && `  [${notes.join('; ')}]`]
    .filter(Boolean)
    .join('\n')
}

function render(page: Page): string {
  const references = page.references ?? {}
  const out: string[] = []
  const meta = page.metadata ?? {}
  out.push(`# ${meta.title ?? '(untitled)'}${meta.roleHeading ? `  (${meta.roleHeading})` : ''}`)
  const platform = meta.platforms?.[0]
  if (platform?.introducedAt) out.push(`Introduced in API ${platform.introducedAt}${platform.deprecated ? ', DEPRECATED' : ''}`)
  const abstract = inline(page.abstract, references)
  if (abstract) out.push('', abstract)

  for (const section of page.primaryContentSections ?? []) {
    if (section.kind === 'declarations') continue
    if (section.kind === 'restEndpoint') out.push('', `## ${section.title ?? 'URL'}`, tokens(section.tokens))
    else if (section.values) {
      out.push('', `## ${section.title ?? 'Possible Values'}`)
      for (const value of section.values) {
        const description = blocks(value.content, references).join(' ').trim()
        out.push(`- ${value.name}${description ? `: ${description}` : ''}`)
      }
    } else if (section.items) {
      const title = section.title ?? section.kind
      out.push('', `## ${title}${section.source ? ` (${section.source})` : ''}`)
      for (const item of section.items) {
        out.push(describeItem(item, references))
        const typeRef = item.type?.find((token) => token.identifier)?.identifier
        if (typeRef && references[typeRef]?.url) out.push(`  -> ${slugOf(references[typeRef])}`)
      }
    } else if (section.content) out.push(...blocks(section.content, references))
  }

  const linked = [...(page.topicSections ?? []), ...(page.seeAlsoSections ?? [])]
  for (const group of linked) {
    out.push('', `## ${group.title ?? 'Related'}`)
    for (const identifier of group.identifiers ?? []) {
      const reference = references[identifier]
      out.push(`- ${reference?.title ?? identifier} -> ${slugOf(reference) || identifier}`)
    }
  }
  return out.join('\n')
}

async function main() {
  const argument = process.argv[2]
  if (!argument || argument === '-h' || argument === '--help') {
    process.stderr.write('usage: node fetch-doc.mts <page | developer.apple.com URL>\n')
    process.exit(argument ? 0 : 2)
  }
  const path = pagePath(argument)
  const url = `${DOCS_JSON}${path}.json`
  const response = await fetch(url)
  if (!response.ok) {
    process.stderr.write(`${response.status} for ${url}\nCheck the page path: open the parent page and follow its "->" links.\n`)
    process.exit(1)
  }
  process.stdout.write(`${render((await response.json()) as Page)}\n\nSource: ${url}\n`)
}

await main()
