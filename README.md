# Babylon Gallery

Explore mathematically addressed RGB images in a browser. Start in the black first room, move between neighboring rooms with the buttons or arrow keys, or visit a random room. Switch between 64 × 64 and 512 × 512 pixels.

Search by name for a reproducible image. Choose, drop, or paste a photo to fit it into the frame. Copy an address or export it to TXT to reopen the same pixels later. PNG export saves the image at the selected resolution. A photo address contains or encodes its pixels, so sharing it also shares the image.

## Standalone HTML

Download [Babylon-Gallery-final-corrected.html](./Babylon-Gallery-final-corrected.html) using **Download raw file** on GitHub and open it directly in a browser. This edition includes the styles, scripts and favicon in one file.

## Run locally

From the repository root, run:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://localhost:8000/`. Serve the files over HTTP so the browser can load native JavaScript modules. Use HTTPS on a public host for clipboard support. The gallery also provides manual copying. No dependency installation, backend, or build step is required.

## Publish on GitHub Pages

1. Commit the project files and push them to the repository's `main` branch, with `index.html` at the root.
2. Open **Settings → Pages → Build and deployment**.
3. Choose **Deploy from a branch**, select **main** and **/ (root)**, then save.
4. After the Pages deployment finishes, open the URL shown in Settings. Relative module, stylesheet and icon paths support a project site such as `/Babylon/`.

## Files

| Path | Responsibility |
| --- | --- |
| `index.html` | Semantic controls, canvas, information dialog and page metadata |
| `css/gallery.css` | Layout, frame, interaction states and responsive styles |
| `assets/favicon.svg` | The original embedded favicon, extracted as a file |
| `js/app.js` | Input handling, display, exports and stale-operation protection |
| `js/resolutions.js` | Supported dimensions |
| `js/generation.js` | Name normalization, deterministic pixels and neighboring rooms |
| `js/images.js` | Canvas conversion, photo decoding, resizing and file export |
| `js/addresses.js` | BV1 and hexadecimal address encoding, validation and decoding |
| `js/rooms.js` | Room records and per-resolution image and address caches |
| `tests/gallery.test.mjs` | Dependency-free regression checks |

## Changes from the single-file edition

The HTML, CSS, SVG favicon and JavaScript now load as separate static resources. The content security policy permits local modules and styles and blocks application network connections. Photos are decoded locally. There are no analytics, accounts, API keys, or remote runtime dependencies.

The project retains the original palette, layout, controls, transitions, seed algorithm, photo resizing and address formats. Unused style declarations were removed. The native hexadecimal decoder now returns its pixel buffer directly. The RGB navigation stride is defined outside the pixel loop. Performance on low-end hardware has not been benchmarked.

## Verification

Run the algorithm and codec tests with Node.js 24:

```sh
node --test tests/*.mjs
```

All five tests passed during preparation. They cover room wraparound, RGB carries, normalized Unicode names, address round trips at both resolutions, and invalid input.

The following browser checks were performed in Chromium 156 on Linux:

- Initial screenshots matched the supplied HTML pixel for pixel at 320×640, 720×600, 721×500, 900×220 and 1280×800. No horizontal page overflow was detected at those sizes.
- A named high-resolution image matched the original canvas. Forward/back navigation restored the pixels. PNG export, photo import, TXT export and address import restored the same random image.
- Clipboard copying, file drop, pasted images, empty-name and empty-file errors, malformed address feedback, modal dismissal with Escape, focus restoration and reduced-motion button styles were checked.
- axe-core 4.10.3 reported zero violations for its WCAG 2 A/AA and 2.1 A/AA tagged rules in name, photo, address and open-dialog states.

Firefox, Safari/WebKit, physical mobile devices, assistive technology, long-session memory use and a live Pages deployment were not verified. Browser photo decoding and resampling can vary by engine.

## Credits and resource provenance

The supplied gallery credits Jonathan Basile’s *Babel Image Archives* and Jorge Luis Borges’s short story *The Library of Babel* as inspirations. This is an independent project. [Babel Image Archives](https://babelia.libraryofbabel.info/)

The favicon and inline SVG control icons come from the supplied HTML. It specifies no separate creator or license for those graphics. The interface uses system fonts, CSS gradients and locally generated images. No external fonts, image packs, scripts or stylesheets are bundled. No project license has been assigned.
