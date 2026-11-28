# fal Serverless × WMA

Eight briefing slides and an appendix with Bhavani Kalisetty’s recommendations for fal Product and Engineering. Next.js, React and TypeScript export static slides and HTML reading pages. The appendix includes original Markdown and benchmark files for coding agents. It never contacts a GPU or requires a credential.

## Run

Use Node 22 or later and install from the lockfile.

```sh
npm ci
npm run build
npm run check
npx --yes serve out
```

For development run `npm run dev`. On Vercel, select `review` as the Root Directory and the Next.js preset. The app expects the domain root. The generated `out/` also works on any static host at its root.

## Present

Use the previous and next buttons, arrow keys, Page Up / Page Down, Home or End. Use Contents to jump to a named slide. The hash in the address bar is a link to the current slide. Press F for full screen where the browser allows it. Next on the appendix slide opens the first reading. Use Next, Previous or the left and right arrow keys to move through all twelve topics. Browser print includes every slide.

[Measurements and sources](public/evidence.md) · [Implementation backlog](public/agents.md)

The original fal mark identifies the platform under review. The deck uses locally bundled Geist Sans and Geist Pixel Square. Their SIL licenses ship in `public/assets/`. The cover uses a bundled Matrix-Game starting image and the replay slide uses raw frames from the documented Moonlit trial. The Matrix-Game license ships alongside the images.
