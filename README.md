# AV Annotator

Mark up venue photos, diagrams and PDF plans with familiar [Evernote annotation tools](https://help.evernote.com/hc/en-us/articles/209005587-Annotate-images-and-PDFs). Place AV equipment, route cables and hand over a plan with a channel list and notes.

![Editor showing a venue photo marked with PA, LED wall, stage monitor and lectern microphone positions](docs/editor.png)

## First drawing

1. Open **Import** and choose an image, a PDF, an Evernote export or a blank page. You can also paste an image or drop files into the editor.
2. Drag an arrow to a point of interest. Double-click it or select the sliders button to add a label. Select the arrow and drag the label independently.
3. Choose a color and stroke size from the bottom bar. The shape, stamp, cable and crop tools have menus.
4. Use **Layers** to select, hide or lock marks. Open layer properties to change the stacking order. Hold Shift to select more than one mark.
5. Choose **Export → Editable project** to keep a portable copy. Use the project name at the top to find saved projects, manage pages or open a fresh copy of the demo.

The editor also includes outlined text, freehand ink, a highlighter, five feedback stamps and a numbered stamp, adjustable stamp pointers, pixelation, cropping, resizing and rotation. Use **⋯ → View original** to compare the current page with and without annotations.

## Bring in an Evernote diagram

1. In Evernote for desktop, select the notes that contain your images or diagrams. Right-click, choose **Export** and select **ENEX**.
2. In AV Annotator, choose **Import → Import from Evernote** and select the `.enex` file.
3. Review the attachment previews and note titles. Select the images and PDFs you need, then choose **Import selected**. A multi-page PDF becomes multiple pages.
4. Add your changes. To take a copy back to Evernote, use **Export → Evernote note** and import the new `.enex` file in Evernote for desktop.

The importer reads embedded images and PDFs, including supported image previews of older sketches. It can also open image-backed Skitch files and extract a PNG, JPEG, WebP or PDF preview from a Skitch ZIP. Existing marks are part of the imported image. For a legacy sketch without a supported preview, export a PNG or PDF from Evernote first.

This is file-based exchange. The app does not connect to your account, edit the original note or import note text, links, tags or entire notebook structures. ENEX exports contain a new note with one flattened PNG per page. The writer uses the [Evernote export schema](https://xml.evernote.com/pub/evernote-export4.dtd) and [ENML](https://xml.evernote.com/pub/enml2.dtd), with a binary content hash for each image reference.

## Plan an AV setup

Choose **Import → Use the stage plan template** for an editable example with a stage box, mixer, camera, loudspeakers and video switcher.

![Stage plan with connected equipment, calibrated cable routes and coverage angles](docs/stage-plan.png)

- **Equipment.** Drag a symbol onto the plan or select it and tap the page. Search 21 audio, video, lighting and infrastructure symbols. Set labels, IDs, channels, rotation and notes in properties.
- **Scale.** Draw a line of known length with **Measure**, select the ruler on the mark and enter the real length in m, cm, mm, ft or in. Each page has its own scale. Uncalibrated measurements use pixels.
- **Cables.** Choose XLR, HDMI, SDI, CAT6, DMX, power, fibre, speaker, USB-C, Dante or other. Drag a straight run, or click each bend and press Enter or **Finish**. Snap the ends to equipment or choose **From** and **To** in properties. Attached ends follow the equipment. Double-click a segment to add a bend, or a bend to remove it.
- **Coverage.** For directional equipment, enable **Show coverage** and adjust direction, spread and reach. Cones illustrate an intended area. Verify performance and dimensions on site. Measurements assume a flat plan drawn to scale. They cannot compensate for perspective, height, slack or service loops.

## Save, share and install

| Export | Contents |
| --- | --- |
| Editable project `.avmark` | Source images, annotations, notes, hidden layers, connections and calibration. Open the file to create a new local copy. |
| PNG or JPEG | Current page with visible marks at the drawing resolution. **Copy image** places a PNG on supported clipboards. |
| PDF | All pages or a range such as `1, 3-5`. Enable **Include annotation summary** to append page numbers, labels, notes, connections and lengths for visible marks. |
| Evernote `.enex` | One note with all pages as flattened images. |
| AV schedule `.csv` | Visible marks, equipment, IDs, notes, endpoints, measured lengths, units and coverage. |

**Storage.** The app processes files in the browser. Autosave uses IndexedDB in the current browser profile and site. Clearing site data, private browsing and device storage limits can affect persistence. Keep an editable file for backups and transfers. If local saving fails, the editor offers a download before you switch projects.

**Privacy.** Pixelation is a visual effect. A project retains the underlying pixels and hidden marks. Use a flattened export for sharing, check the result, and review any notes before including a PDF summary or CSV. Imported PDFs are rendered as images, so text, form fields and original annotation objects lose their editability. Exported copies do not inherit password protection.

**Installation.** Use a production build on HTTPS or localhost. Open **⋯ → Install app** for the offline cache status. In Chrome or Edge, choose Install in the address bar or browser menu. On iPhone or iPad, use Safari → Share → Add to Home Screen. In Safari on macOS, use File → Add to Dock. Let offline setup finish before leaving Wi-Fi. Test the installed app on the device you plan to use.

**File limits.** Projects support 60 pages. The importer accepts ENEX files up to 280 MiB and individual source images or PDFs up to 100 MiB. Large images are scaled down to fit 32 megapixels and 16,384 pixels per side. PDF pages render at up to 2.5 pixels per point with a 3,400-pixel longest side. The original paper size is kept for PDF export unless the page is cropped or resized. Device memory can impose lower limits.

## Keyboard and touch

| Action | Shortcut |
| --- | --- |
| Select, pan | V, G or hold Space and drag |
| Arrow, text, pen, highlighter, eraser | A, T, M, H, E |
| Rectangle, rounded rectangle, ellipse, line | R, U, O, L |
| Stamp, pixelate, crop | P, X, K |
| Cable, measure, search equipment | C, D, / |
| Undo, redo, duplicate | Ctrl or Cmd with Z, Shift+Z, D |
| Open files, save editable copy | Ctrl or Cmd with O, S |
| Fit, focus mode, help | 0, F, ? |
| Previous or next page | Page Up or Page Down |
| Finish text or cable, cancel | Enter, Esc |

Evernote's Ctrl+Alt tool combinations also work. Shift constrains angles while drawing. Shift+Enter inserts a line break in text. Pinch to zoom on a touch device. Open **AV library** to reach symbols and layers on smaller screens.

## Development

Use Node.js 24 or newer and npm. The app uses React, TypeScript, Vite, Canvas 2D and PDF.js. No API keys or database server are required.

```sh
npm ci
npm run dev
```

To build and test from a clean checkout, run the following commands.

```sh
npm run format:check
npm run check
npx playwright install chromium
npm run test:browser
```

`npm run check` runs the unit tests, checks TypeScript and creates `dist/`. The Playwright suite reads those build files into an isolated test origin. Rebuild after source changes. The tests use synthetic documents and the bundled sample. Chromium also checks touch gestures, installability and offline editing. Set `CHROMIUM_PATH` to use a system Chromium executable.

```sh
npx playwright install firefox webkit
AV_BROWSER=firefox npm run test:browser
AV_BROWSER=webkit npm run test:browser
```

Use `npm run preview` to try the production build locally. For deployment, serve the contents of `dist/` together over HTTPS with standard JavaScript, module, WebAssembly and web manifest MIME types. Keep the service worker and the PDF assets alongside the generated files. The app uses relative paths and can live under a subdirectory. Development mode skips the service worker.

## License

[MIT](LICENSE). The production build includes third-party notices and the licenses for PDF decoders and fonts. The venue photo is an AI-generated example. The stage plan is illustrative. AV Annotator is an independent project with no affiliation with Evernote.
