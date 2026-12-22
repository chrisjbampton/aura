/**
 * A page from a folder of the user's. An agent may have written it: scripts run, but without allow-same-origin it
 * cannot reach Aura.
 */
export function SandboxedFrame({ src, title, className, style }: {
  src: string
  title: string
  className?: string
  style?: React.CSSProperties
}) {
  return (
    <iframe
      src={src}
      title={title}
      sandbox="allow-scripts allow-popups allow-downloads"
      referrerPolicy="no-referrer"
      className={`bg-white ${className ?? ''}`}
      style={style}
    />
  )
}
