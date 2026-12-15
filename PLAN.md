# Carousel Studio implementation plan

## Architecture

Build a static Vite app with React, strict TypeScript, Tailwind and Zustand. Use JSZip for downloads, Vitest for pure logic and Playwright Chromium for real image decoding, storage, pointer input and pixel comparisons. Bundle all dependencies locally. Use Vite base `./` and no path-based routing. No server, accounts, remote assets or external storage.

- Keep one active document in memory. Zustand actions call pure document operations. Components select only the state they display. The library reads project summaries from storage. Decoded images and generated shadow surfaces live in a disposable cache outside React and history.
- Separate document state from view state (active slide, selection, zoom, scroll, guides, gesture draft, save status and history). Render the draft during pointer movement. Commit once on pointer-up or inspector change, cancel on Escape or lost capture. Keep up to 50 immutable document snapshots, share asset references, clear redo on a new edit and reset history on project switch. Undo and redo schedule saves.
- Use a dark desktop shell with left tools, scrollable workspace, right inspector and layer list. Collapse side panels into drawers on narrow screens. Keep touch targets screen-sized. Use native scrolling, space-drag pan and pointer capture on handles. Fit the strip to available space and preserve the logical point under the cursor when zooming.

## One coordinate system for editing and export

1. Work in logical pixels. Strip width is 1080 × slide count, height H is 1350 or 1080. Slide i starts at 1080 × i, zero-based. Keep floating-point coordinates through rendering. Only the viewport applies zoom. Give the scroll container a spacer sized to the zoomed strip and scale the inner strip from its top left. Convert client coordinates by subtracting the scaled strip's bounding rect origin and dividing by zoom. The rect already includes scrolling.
2. A pure geometry function returns photo, matte and shadow rectangles in layer-local coordinates, the forward and inverse matrices, transformed corners and visual bounds. The photo is centered at local (0, 0), with width w and height h derived from the asset ratio. Matte extends p logical pixels on all sides when enabled, otherwise p = 0. For clockwise angle θ in radians, the six CSS/Canvas matrix values are (cos θ, sin θ, −sin θ, cos θ, cx, cy). Both renderers use these same values. Resize changes w, keeping the matte width independent of photo size.
3. Use an absolutely positioned DOM wrapper at strip origin per layer, transform origin (0, 0), with the shared matrix. Position children at their local rectangle offsets. Paint in order, shadow, solid white matte including the area behind transparent pixels, then the decoded image. No frame means only the image. Disable native image drag and default image sizing rules. Clip once at the strip boundary. Draw slide numbers, dividers, guides and controls in a separate UI overlay.
4. Generate the soft shadow once per matte size as a transparent Canvas 2D bitmap in local space. Use a black 25% shadow, blur 18 px, offset (0, 10), with 64 px bleed on every side. Draw the white rectangle with its shadow into the same bitmap, resetting shadow state afterward. Use the bitmap as the DOM decoration canvas and draw that same surface at the same local rect during export. Rotate the whole group, including the offset. This avoids browser differences between CSS box-shadow and Canvas shadowBlur. Cap the backing bitmap at 4096 px per edge and 8 megapixels, scaling blur and offsets by the same backing scale. Keep the logical destination rect unchanged. Reuse identical decorations and release unused ones. Draw the photo separately at full stored resolution.
5. For each output, allocate an unscaled canvas of the requested dimensions, fill the project background, then visit layers back to front. Await asset decode, save context, translate by (−1080 × i, 0) for a slide or (0, 0) for panorama, concatenate the shared matrix, draw local decoration and image, then restore. Let the canvas clip. Never crop a source at a slide edge or round each slide's layer positions. Include shadows crossing a boundary even when the photo is outside. Exclude all UI, viewport scaling and device pixel ratio.
6. Verify at zoom 1 and device scale 1 with chrome hidden. Compare a DOM screenshot against decoded PNG output for an asymmetric, fractional-position, rotated alpha fixture with frame on and off. Check corner landmarks within 1 px, solid interiors within 2 RGB levels and allow antialiasing differences in a 2 px edge band. Check shadow samples on both sides of a divider. Compare adjacent PNGs stitched together with the panorama crop, including the seam columns. Repeat export after zoom, scroll and selection changes and require identical decoded pixels. JPEG gets dimension and visual tolerance checks because encoding is lossy.

## Documents, images and storage

| Record | Persisted fields and invariants |
| --- | --- |
| Project | id (UUID), name, createdAt and updatedAt (UTC ISO strings), aspect (4:5 or 1:1), slideCount (integer 1–20), background (#RRGGBB), layers (ordered bottom to top), assets (map by asset ID). Default to one portrait slide and white background. |
| Layer | id, assetId, cx, cy, width, rotation (degrees), frameEnabled, frameWidth (logical px, default 24, range 0–120). Require finite values and positive width. Height = width × asset.height / asset.width. Derive shadow from frameEnabled. |
| Image asset | id, original filename, stored pixel width and height, hasAlpha, MIME type and matching base64 data URL. Store once per project regardless of layer duplicates. Never persist File objects, blob URLs, DOM nodes or decoded buffers. |

- Use one key `carousel:v1:project:<uuid>` per project containing a versioned JSON envelope with schemaVersion 1 and the complete project. Scan matching keys for library summaries at launch, sort by updatedAt and cache summaries in memory. The optional `carousel:v1:lastOpen` key is a hint. Ignore stale hints. A single project write is atomic and needs no separate index update. Project duplication creates an independent copy with new project ID and timestamps and consumes additional quota.
- Debounce saves by 500 ms after committed edits. Serialize only currently referenced assets. Retain deleted assets in old snapshots until history evicts them. Flush pending changes before switching projects and on visibility hidden or pagehide. Cancel pending timers on deletion. If saving fails, keep the active document dirty, preserve the previous successful record, and offer retry, JSON backup or explicit discard before leaving. Mark saved only after successful project write. Detect changes to the open key from other tabs and suspend automatic overwrites pending reload or save-as-copy.
- Treat ~5 MB as a rough origin budget. Estimate total key and value string sizes, subtract the old record on replacement and include actual base64 overhead from serialized data. Show projected usage before large imports. The browser's setItem result is authoritative. Catch quota and access errors on all storage operations. Show a persistent unsaved warning with recovery actions, including removing unused projects or reimporting smaller photos. Support an in-memory session and JSON download when storage is blocked.
- File picker and drop share a sequential pipeline. Decode in selection order with orientation applied once. Start with a 2560 px longest edge, never upscale. Inspect alpha bytes in bounded strips of the resized canvas, including isolated translucent pixels. Encode opaque images as JPEG at quality 0.86, transparent ones as PNG or alpha WebP after verifying support. If projected usage is high, try lower JPEG quality down to 0.70 and smaller dimensions down to a 1080 px longest edge, preserving alpha. Show size and resolution tradeoffs before accepting further reduction. Report per-file decode failures and release temporary resources. Use the final encoded asset for both preview and export.
- Backup uses the same self-contained envelope, including unsaved edits. Validate version, IDs, references, limits, finite geometry, supported raster MIME, actual decode and dimensions before adding a new project with a fresh ID. Reject remote URLs and unsupported versions. Isolate corrupt records in the library and allow raw download or confirmed deletion. Never clear the origin.

## Editing defaults

- Use the slide under the viewport center unless a slide is explicitly selected. Clamp the index after count changes. Append or remove from the right. Warn before shrinking if content will be clipped. Preserve layer coordinates and make off-strip layers recoverable via the layer list and Center. Aspect changes shift centers vertically by half the height difference.
- Smart landscape placement sets h = H and aligns the left edge to the current slide start. Portrait and square photos use Fit. Overlay uses 60% of Fit, centered. For multi-import advance the target by the number of slides occupied, clamping to the last slide. Keep slide count user-controlled. Start all photos unframed.
- Fit and Fill use the smaller and larger of the slide-to-photo scale ratios respectively. Span fits height and aligns left. These actions reset rotation and size the photo itself, excluding decoration. Center moves only the center. Duplicate shares the asset, offsets by 24 px and inserts immediately above. Forward and backward swap neighbors.
- Resize by projecting the pointer vector from the fixed opposite corner onto the rotated aspect-locked diagonal, clamping to a positive minimum. Put handles on photo corners. Rotate by the change in pointer angle about the center. Snap transformed matte bounds and center to nearby slide edges and centers within 6 screen px divided by zoom, excluding shadow. Show only winning guides. Arrow keys move 1 logical px, Shift moves 10. Handle Delete, Cmd/Ctrl+D, Cmd/Ctrl+Z and Shift+Cmd/Ctrl+Z only outside editable controls.

## Planned file tree

```text
.github/workflows/pages.yml
README.md
index.html
package.json
pnpm-lock.yaml
tsconfig.json
vite.config.ts
playwright.config.ts
src/
  main.tsx
  App.tsx
  styles.css
  model/       types.ts  document.ts  geometry.ts  placement.ts  gestures.ts
  state/       store.ts  history.ts  autosave.ts
  storage/     projects.ts  backup.ts
  images/      import.ts  cache.ts
  render/      scene.ts  decoration.ts  canvas.ts  downloads.ts
  editor/      Workspace.tsx  Layer.tsx  Guides.tsx  Handles.tsx  shortcuts.ts
  ui/          Library.tsx  Toolbar.tsx  Inspector.tsx  LayerList.tsx  SaveStatus.tsx
tests/
  unit/        document.test.ts  geometry.test.ts  gestures.test.ts  storage.test.ts  export.test.ts
  e2e/         import.spec.ts  workspace.spec.ts  editing.spec.ts  projects.spec.ts
               parity.spec.ts  downloads.spec.ts  mobile.spec.ts  pages.spec.ts
  fixtures/    images.ts  projects.ts  pixels.ts
```

## Build order and verification

Each step adds its named tests alongside the feature. Commands run from the repository root after that step. Browser tests use Playwright's managed Vite server, a clean browser context and local generated fixtures. Unit tests run in Node with injected storage, timers and drawing spies.

| Step | Deliverable and acceptance check | Verify |
| --- | --- | --- |
| 1 | Scaffold in place with Node 24, pnpm lockfile, Vite relative base, Tailwind, strict typecheck, build, Vitest limited to tests/unit and Playwright limited to tests/e2e. Install Chromium. | `pnpm install --frozen-lockfile && pnpm exec playwright install chromium && pnpm typecheck && pnpm build` |
| 2 | Define document operations and history. Test count limits, aspect switch, reorder, duplicate references, snapshot undo and redo invalidation. | `pnpm exec vitest run tests/unit/document.test.ts` |
| 3 | Implement matrices, bounds and placement. Test round trips, 90° and arbitrary angles, frame bleed and both slide heights. | `pnpm exec vitest run tests/unit/geometry.test.ts` |
| 4 | Implement resize, rotate, snap and pointer conversion. Test fixed corner, crossed handles, zoomed threshold and scrolled origin. | `pnpm exec vitest run tests/unit/gestures.test.ts` |
| 5 | Add storage adapter, backup validation and autosave. Test replacement, debounce, stale timers, missing references, corrupt data, denied access and failed writes preserving the old value. | `pnpm exec vitest run tests/unit/storage.test.ts` |
| 6 | Connect picker, drop, encoded asset cache and placement to a new project. Check batch order, orientation, downscaling, alpha, overlay and invalid files. | `pnpm exec playwright test tests/e2e/import.spec.ts` |
| 7 | Build strip, DOM layers, shared decoration, dividers, numbering, background, count, aspect, fit, zoom and pan. Check visible bounds and scroll behavior. | `pnpm exec playwright test tests/e2e/workspace.spec.ts` |
| 8 | Wire handles, guides, keyboard commands, inspector, layer list and history. Exercise every action, including frame width, input focus and one undo per drag. | `pnpm exec playwright test tests/e2e/editing.spec.ts` |
| 9 | Connect library CRUD, duplication, autosave status and backup transfer. Test reload, cross-tab conflict, quota recovery and unsaved JSON round trip. | `pnpm exec playwright test tests/e2e/projects.spec.ts` |
| 10 | Implement canvas renderer. Assert dimensions, background, paint order, slide translation, matrix order and context isolation. | `pnpm exec vitest run tests/unit/export.test.ts` |
| 11 | Run browser pixel checks described above for both aspects, including a shadow-only crossing. Save diff images on failure. | `pnpm exec playwright test tests/e2e/parity.spec.ts` |
| 12 | Add format choice, current slide, panorama and sequential JSZip export. Decode downloads, inspect ZIP entries 01 through 20, verify MIME and test allocation failure recovery. | `pnpm exec playwright test tests/e2e/downloads.spec.ts` |
| 13 | Finish responsive drawers and touch input. Exercise import, selection, drag, pan and export at 390 × 844 and check desktop control coverage. | `pnpm exec playwright test tests/e2e/mobile.spec.ts tests/e2e/editing.spec.ts` |
| 14 | Add README with features, local development, storage limits, backup and Pages setup. Add main-push Actions workflow with pnpm install --frozen-lockfile, checks, build, upload of dist and Pages deployment. Serve built dist under a nested path in the Pages smoke test and check assets and app launch. | `pnpm build && pnpm exec playwright test tests/e2e/pages.spec.ts` |

Run the complete release check with `pnpm install --frozen-lockfile && pnpm typecheck && pnpm exec vitest run && pnpm build && pnpm exec playwright test`.

## Risks and release checks

- A 20-slide portrait panorama is 21600 × 1350, about 111 MiB for one RGBA buffer alone. Probe actual canvas allocation and far-corner readback, catch null blobs and encoding failures, and offer slide ZIP if unsupported. Reuse one slide canvas, encode blobs sequentially, use ZIP STORE for already compressed images, show progress, release object URLs and free canvases after use.
- Freeze an immutable project snapshot during export. Wait for every referenced image, fail visibly on missing data and prevent duplicate export jobs. Never silently omit a layer. Test on a phone with limited memory and in Safari as well as Chromium.
- Browser compositing and JPEG compression can vary at edges. Use lossless output for geometry regression tests. Inspect real swipes across a rotated matte, a transparent cutout and a landscape spanning three slides. Warn that a downscaled source can soften when enlarged.
- localStorage is synchronous, origin-wide and removable by the browser. Avoid serialization during pointer movement. Test private browsing, a full origin and two projects sharing the quota. Encourage JSON backups before clearing site data or changing deployment origin.
- GitHub Pages requires Actions as the Pages source and deployment permissions for Pages and OIDC. Verify the published project subpath after the first main push. Local tests cover relative assets only.
