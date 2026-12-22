import { forwardRef } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import { useNodeModal } from '@/lib/nodeModal'

/** A link to a node, wherever it appears: opens it in the node modal over the current page. */
export const NodeAnchor = forwardRef<HTMLAnchorElement, { nodeKey: string } & Omit<LinkProps, 'to' | 'state' | 'replace'>>(
  ({ nodeKey, ...props }, ref) => {
    const { linkTo } = useNodeModal()
    return <Link ref={ref} {...props} {...linkTo(nodeKey)} />
  },
)
NodeAnchor.displayName = 'NodeAnchor'
