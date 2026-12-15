# Carousel Studio — product brief

A local-only, modern React web app for making seamless Instagram carousels,
inspired by the SCRL app and by Clayton's post
https://www.instagram.com/p/DSp5dYRjcwM/ (slides verified 1080x1350, 4:5).

## Core idea
One continuous horizontal canvas made of N slides side by side. Each slide is
1080x1350 logical px (4:5 portrait; also offer 1:1 1080x1080). Photos can sit
anywhere on the strip, so a landscape photo naturally spans / breaks across
multiple slides and swiping feels seamless. Export slices the strip into
per-slide 1080-wide images.

## Must-have features (v1)
1. Slides: add/remove slides (1-20), slide dividers + numbers on canvas,
   project background color picker.
2. Photo upload: file picker + drag-and-drop, multiple files at once.
   - Smart placement: a wide/landscape photo is placed fit-to-canvas-height so
     it spans across slides; a portrait/square photo fits within one slide.
   - "Add overlay" placement: smaller, centered on the current slide.
   - Per-layer actions: Fill slide, Fit slide, Span (fit height), center.
3. Overlay photos with optional frame: simple white matte frame (padding +
   soft shadow), toggle per layer, adjustable frame width. This matches the
   white-framed inset photos in Clayton's post.
4. Transparent images: PNG/WebP with alpha must keep transparency (no forced
   background). Detect alpha on import; transparent images default to no frame
   and no shadow. If the user turns the frame on, the white matte goes behind.
5. Editing: drag to move, corner handles to resize (aspect locked), rotate
   handle, snap to slide edges/centers with guide lines, arrow-key nudge,
   delete, duplicate, bring forward / send backward, layer list panel.
6. Canvas UX: zoom controls + fit, horizontal scroll/pan, dark modern editor
   UI (Figma/SCRL feel), left toolbar, right inspector for selected layer.
7. Persistence: localStorage only, no backend, no accounts.
   - Multiple projects: create / open / rename / delete / duplicate.
   - Autosave (debounced). Images stored as data URLs, downscaled/compressed
     on import to respect the ~5MB localStorage quota (opaque -> JPEG,
     alpha -> PNG/WebP), with a clear quota warning instead of silent failure.
   - Export/import a project as a JSON file for backup.
8. Export: render each slide at full 1080x1350 (or 1080x1080) via canvas 2D,
   replicating layer position/rotation/frame/shadow exactly (WYSIWYG).
   Download all slides as a ZIP, a single slide, or the full panorama strip.
   PNG and JPEG options.
9. Undo/redo.

## Explicitly out of scope for v1
Text layers, stickers, filters, video, accounts, cloud sync, posting to
Instagram. Keep the core excellent; these can come later.

## Tech
- pnpm + Vite + React + TypeScript. Tailwind CSS for styling. Zustand (or reducer)
  for state. JSZip for export. Vitest for geometry/export unit tests.
- Editing surface: DOM (absolutely positioned layers) for crisp interaction;
  export: canvas 2D with shared transform math. The two must agree.
- Static build deployable to GitHub Pages (relative base path), with a
  GitHub Actions workflow that builds and deploys on push to main.
- README with dev/deploy instructions and feature list.

## Quality bar
- `pnpm build` and typecheck pass, unit tests pass.
- No placeholder UI: every button works.
- Works at desktop widths; usable (not necessarily perfect) on a phone.
- Keyboard: arrows nudge, Delete removes, Cmd/Ctrl+Z / Shift+Cmd/Ctrl+Z undo/redo,
  Cmd/Ctrl+D duplicate.

## Reference post findings (checked 2026-12-14, all 11 slides)
- 4:5 slides. Built as one long collage canvas sliced into slides: background
  photos continue across boundaries (e.g. 6->7), insets can bleed off edges
  and cross boundaries.
- White frame style: THIN hairline white border, roughly 0.5% of slide width
  (~5-6px at 1080 wide), uniform on all sides, square corners, NO drop shadow.
  Default frame width should be ~6 logical px, shadow off by default (keep
  width adjustable and shadow as an option for other looks).
- Insets: axis-aligned in the post (rotation still supported), often 1-3 per
  slide, overlapping each other, layered over full-bleed backgrounds.
- One unframed transparent cutout element (slide 2) — confirms transparent
  overlay support matters.
- No text/stickers in the post; v1 scope stands.
