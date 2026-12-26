/** The finished still drawing of a scene. Hidden while the live strands are drawing. */
export function Still({ name }: { name: string }) {
  return (
    <picture className="still">
      <source media="(min-width: 1024px)" srcSet={`/stills/${name}.svg`} />
      <img src={`/stills/${name}-phone.svg`} alt="" loading="lazy" decoding="async" />
    </picture>
  );
}
