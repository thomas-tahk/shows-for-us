import type { ShowImage } from '../data/show'
import { displayAuthor } from '../data/photoAuthor'

/** "Photo by <author> (source), <licence>": the licence links when the file has a licence URL. */
export default function PhotoCredit({ image, linkClass, className = '' }: { image: ShowImage; linkClass: string; className?: string }) {
  return (
    <p className={`text-xs text-[var(--hero-ink-soft)] break-words ${className}`}>
      Photo by {displayAuthor(image.author)} (<a className={linkClass} href={image.source_url} rel="noopener noreferrer">source</a>),{' '}
      {image.license_url ? <a className={linkClass} href={image.license_url} rel="noopener noreferrer">{image.license}</a> : image.license}
    </p>
  )
}
