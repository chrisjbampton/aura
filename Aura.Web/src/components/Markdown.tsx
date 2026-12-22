import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { NodeKeyLink } from '@/components/NodeKeyLink'
import { NODE_HREF, remarkNodeKeys } from '@/lib/remarkNodeKeys'

const nodeKeyComponents: Components = {
  a: (props) => {
    const attributes = { ...props }
    delete attributes.node // the syntax tree node, not an attribute
    return attributes.href?.startsWith(NODE_HREF)
      ? <NodeKeyLink nodeKey={attributes.href.slice(NODE_HREF.length)}>{attributes.children}</NodeKeyLink>
      : <a {...attributes}>{attributes.children}</a>
  },
}

/** `linkNodeKeys` makes node keys in the text open the node. */
export function Markdown({ children, className, linkNodeKeys }: { children: string; className?: string; linkNodeKeys?: boolean }) {
  return (
    <div className={`prose prose-sm dark:prose-invert max-w-none ${className ?? ''}`}>
      <ReactMarkdown
        remarkPlugins={linkNodeKeys ? [remarkGfm, remarkNodeKeys] : [remarkGfm]}
        components={linkNodeKeys ? nodeKeyComponents : undefined}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}
