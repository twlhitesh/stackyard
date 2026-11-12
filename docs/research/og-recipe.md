# The link preview image (public/og.png)

1200 x 630, made from the real desk so the preview is what people will see.

1. `npm run build`, then `node scripts/serve-dist.mjs 4173`.
2. In a browser at 1200 x 630, open http://localhost:4173/stackyard on a fresh profile (no saved discs, no moved discs).
3. Hide the desk's titles, footer, balloon and composer, and lay a dark gradient over the left 55% with the mark,
   "Stackyard", the headline "Describe an app. Get one you can read." (Pixelify Sans 52 px, "can read." on lantern
   yellow) and one line of copy (Atkinson Hyperlegible 21 px). The exact overlay is in the build log for Nov 10.
4. Screenshot, then compress into public/og.png.

Check it with any link-preview tool after deploying; `og:image` is an absolute URL built from SITE_URL or Vercel's
production domain (vite.config.ts).