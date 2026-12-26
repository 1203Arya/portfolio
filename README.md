# Aryaman Sharma, portfolio

Personal portfolio site. Built with Next.js, React, SCSS, GSAP, Three.js and Lenis.

## Run it

Needs Node.js 22.18 or later.

```bash
npm install
npm run dev
```

`npm run build` makes the production build and `npm start` serves it. `npm run lint` and `npm run typecheck` check the code.

## Settings

| Name | What it is |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | The site's public address, such as `https://example.com`. Used in the sitemap, share images and structured data. On Vercel it defaults to the production address. |

## Where things are

- `src/content`: all the text and project details
- `src/lib/strands`: the drawing that runs through every page
- `src/components/home`: the scenes on the home page
- `src/components/work`: the project pages
- `data`: the benchmark results and metro network that the drawings use
- `scripts/build-stills.ts`: draws the still versions, for visitors who have motion or JavaScript off
