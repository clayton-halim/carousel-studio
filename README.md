# Carousel Studio

A local-only editor for seamless image carousels. Arrange photos across a continuous strip, then export individual 1080 px slides or a panorama.

## Features

- 1–20 portrait (4:5) or square slides with a custom background.
- Multiple images, transparent cutouts, adjustable matte frames and optional shadows; drag, crop, resize, rotate, snap, align within a slide and reorder layers.
- Layers grouped and filtered by slide, with span badges and drag or button controls to move photos between slides.
- Zoom, fit, keyboard editing, undo and redo, and a responsive editor.
- Multiple locally saved projects, with JSON backup and restore.
- PNG or JPEG export of the current slide, the panorama, or all slides in a ZIP.

## Development

Use Node.js 24 and the pnpm version declared in `package.json` (Corepack can install it).

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm typecheck
pnpm exec vitest run tests/unit
pnpm build
```

For browser tests, install Chromium with `pnpm exec playwright install chromium`, then run `pnpm exec playwright test`. Build first for the nested-path Pages test. The development server and browser tests need permission to bind localhost.

## Storage and backups

Projects and their encoded images are stored in IndexedDB on this origin. Existing localStorage projects migrate automatically when the library opens; unreadable records remain available for recovery. Browser storage limits vary, and larger images and duplicate projects consume more space. If saving fails, the editor keeps the current project in memory and shows recovery options. Export a JSON backup regularly, especially before clearing browser data, changing browsers or moving to another site address. Import the JSON from the project library to restore it. Browser data can be deleted by the user or browser and is not synced to a server.

## Deploy to GitHub Pages

1. Push this repository to GitHub and set the default branch to `main`.
2. In repository Settings → Pages, choose **GitHub Actions** as the build and deployment source.
3. Push to `main` or run the “Deploy GitHub Pages” workflow manually. It installs locked dependencies, checks and builds the app, then deploys `dist`.
4. Open the URL shown by the workflow and verify the app loads. The build uses relative asset paths so it also works under a repository subpath. Storage on the deployed origin is separate from local development storage; transfer projects using JSON backups.
