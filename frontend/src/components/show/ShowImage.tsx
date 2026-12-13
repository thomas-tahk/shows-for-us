import type { ShowImage as Img } from '../../data/show'

/** The hero photo itself. Reports a failed load so the hero can drop the frame and the credit with it. */
export default function ShowImage({ image, title, onFail }: { image: Img; title: string; onFail: () => void }) {
  return (
    <img
      src={image.url}
      alt={`${title}, promotional image`}
      onError={onFail}
      className="h-full w-full object-cover object-[60%_20%]"
    />
  )
}
