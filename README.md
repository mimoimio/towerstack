# Tower Stack

A tiny one-tap tower stacking game built with Vue 3, Vite, and a canvas isometric renderer. No game engine, no extra dependencies.

**Play:** https://mimoimio.github.io/towerstack/

## How to play

Blocks slide back and forth above the tower. Tap, click, or press **Space** to drop the block. Any overhang is sliced off, so the tower gets narrower as you climb. Miss the block completely and it's game over. Land close to perfectly to keep the full width and build a combo.

Best score is saved in `localStorage`.

## Run locally

```bash
npm install
npm run dev
```

Build:

```bash
npm run build
npm run preview
```

## Deploy

Pushing to `main` runs `.github/workflows/deploy.yml`, builds the site, and publishes `dist/` to GitHub Pages.

If the workflow's **Configure Pages** step cannot auto-enable Pages with the repo token, do this once: **Settings → Pages → Build and deployment → Source: GitHub Actions**, then re-run the workflow.
