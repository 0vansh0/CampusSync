type CampusSyncMarkProps = {
  size?: number
  className?: string
  alt?: string
}

export function CampusSyncMark({ size = 32, className = '', alt = 'CampusSync' }: CampusSyncMarkProps) {
  return <span role={alt ? 'img' : undefined} aria-label={alt || undefined} className={`relative inline-block shrink-0 overflow-hidden ${className}`} style={{ width: size, height: size }}>
    <img src="/campussync-mark.svg" alt="" aria-hidden="true" draggable="false" className="h-full w-full select-none object-contain" />
  </span>
}

export function CampusSyncBrand({ className = '', markSize = 36, textClassName = '' }: { className?: string; markSize?: number; textClassName?: string }) {
  return <span className={`inline-flex items-center gap-2.5 ${className}`}>
    <CampusSyncMark size={markSize} alt="" />
    <span className={`font-bold tracking-tight ${textClassName}`}>CampusSync</span>
  </span>
}
