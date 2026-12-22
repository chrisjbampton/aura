// Turns node keys written in markdown (N-941, PLAT-250, HUB-my-scope) into links marked for the renderer.

export const NODE_HREF = '#node:'

/** An upper-case prefix and at least one hyphenated part. Whether such a node exists is the link's business. */
const KEY = /\b[A-Z][A-Z0-9]*(?:-[A-Za-z0-9]+)+\b/g

interface MdNode {
  type: string
  value?: string
  url?: string
  children?: MdNode[]
}

const link = (key: string, label: MdNode): MdNode => ({ type: 'link', url: NODE_HREF + key, children: [label] })

function split(text: string): MdNode[] {
  const parts: MdNode[] = []
  let from = 0
  for (const match of text.matchAll(KEY)) {
    if (match.index > from) parts.push({ type: 'text', value: text.slice(from, match.index) })
    parts.push(link(match[0], { type: 'text', value: match[0] }))
    from = match.index + match[0].length
  }
  if (from < text.length) parts.push({ type: 'text', value: text.slice(from) })
  return parts
}

function visit(node: MdNode) {
  if (!node.children || node.type === 'link' || node.type === 'linkReference') return
  node.children = node.children.flatMap((child) => {
    if (child.type === 'text') return split(child.value ?? '')
    // A key quoted as code, on its own, still names a node.
    if (child.type === 'inlineCode' && child.value?.match(KEY)?.[0] === child.value) return [link(child.value!, child)]
    visit(child)
    return [child]
  })
}

export const remarkNodeKeys = () => (tree: MdNode) => visit(tree)
