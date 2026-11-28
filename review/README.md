# The first playable frame

A browser presentation for the fal Serverless and WMA teams. Next.js, React and TypeScript export static HTML, CSS, JavaScript, fonts and Markdown. It never contacts a GPU or requires a credential.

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

Use the previous and next buttons, arrow keys, Page Up / Page Down, Home or End. Use Contents to jump to a named slide. The hash in the address bar is a link to the current slide. Press F for full screen where the browser allows it. In the cost calculator, use the arrow keys inside its radio group to change the arrival gap. Browser print includes every slide.

[Speaker notes](public/speaker-notes.md) · [Measurements and sources](public/evidence.md) · [Engineering briefs](public/briefs/)

The original fal mark identifies the platform under review. The deck uses locally bundled Public Sans and Chivo Mono. Their SIL licenses ship in `public/assets/`.
