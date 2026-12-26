import Image from "next/image";
import css from "./Shot.module.scss";

type Props = { src: string; alt: string; caption: string; width?: number; height?: number; sizes: string; phone?: boolean };

/** A real screenshot, unedited, with a caption saying what it shows. */
export function Shot({ src, alt, caption, phone, width = phone ? 1170 : 2880, height = phone ? 2364 : 1800, sizes }: Props) {
  return (
    <figure className={css.shot} data-shot="">
      <div className={css.frame}>
        <Image src={src} alt={alt} width={width} height={height} sizes={sizes} />
      </div>
      <figcaption data-quiet="">{caption}</figcaption>
    </figure>
  );
}
