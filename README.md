# Babylon Gallery

[Open Babylon Gallery](https://huntmilman-glitch.github.io/Babylon/)

Explore mathematically addressed RGB images in a browser. Start in the black first room, move between neighboring rooms with the buttons or arrow keys, or visit a random room. Switch between 64 × 64 and 512 × 512 pixels.

Search by name for a reproducible image. Choose, drop, or paste a photo to fit it into the frame. Copy an address or export it to TXT to reopen the same pixels later. PNG export saves the image at the selected resolution. A photo address contains or encodes its pixels, so sharing it also shares the image.

## Standalone HTML

Download [Babylon-Gallery-final-corrected.html](./Babylon-Gallery-final-corrected.html) using **Download raw file** on GitHub and open it directly in a browser. This edition includes the styles, scripts and favicon in one file.

## Run the modular site locally

From the repository root, run:

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Open `http://localhost:4173/`. Serve the files over HTTP so the browser can load native JavaScript modules. Use HTTPS on a public host for clipboard support. The gallery also provides manual copying. No dependency installation, backend, or build step is required.

## Update both editions

Edit the modular sources below. From the repository root, use Node.js 24 to regenerate the downloadable HTML and run the tests.

```sh
node scripts/standalone.mjs
node --test tests/*.mjs
```

Commit the generated file alongside source edits. The generator follows relative named imports from `js/app.js`, inlines the CSS and SVG, embeds the license, and computes SHA-256 CSP hashes using UTF-8 and LF. Keep module-level names unique and use named function and constant exports. The test suite checks the generated file byte for byte and validates both hashes.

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
| `scripts/standalone.mjs` | Offline HTML generator using Node built-ins |
| `Babylon-Gallery-final-corrected.html` | Generated single-file edition |
| `LICENSE` | MIT terms |
| `.nojekyll` | Serve static files directly on Pages |

## Navigation and address limits

The search tabs change the input method and preserve the current image. Left and Right cycle tabs when a tab has focus. Home and End select the first and last tabs. Elsewhere, arrow keys move between frames unless focus is in an editor or the dialog is open.

Random rooms use a wrapping 128-bit identifier. Other images move by a reversible RGB step at the selected resolution and are labeled “Adjacent frame”. Reversing the step restores the pixels at that resolution. It does not recover the original photo or name metadata. Switching resolution alone uses the same room.

The input accepts 2,000,000 UTF-16 code units including whitespace. TXT imports are limited to 2,000,000 bytes. Addresses are ASCII. Hex takes 24,576 characters at Low or 1,572,864 at High. Uncompressed BV1-R takes 16,392 or 1,048,584 including the prefix. BV1-S seeds are limited to 4,000 UTF-8 bytes after normalization and prefixing. BV1-Z is bounded before inflation and must decode to exactly three bytes per pixel.

Preview, copy and TXT export share one encoding job. A new frame cancels the previous job. Browsers without native byte conversion methods process large inputs in chunks. Canvas readback and native conversions still run on the main thread.

## Privacy and compatibility

The HTML, CSS, SVG favicon and JavaScript now load as separate static resources. The content security policy permits local modules and styles and blocks application network connections. Photos are decoded locally. There are no analytics, accounts, API keys, or remote runtime dependencies.

The project retains the original palette, layout, controls, transitions, seed algorithm, photo resizing and address formats. Unused style declarations were removed. The native hexadecimal decoder now returns its pixel buffer directly. The RGB navigation stride is defined outside the pixel loop. Performance on low-end hardware has not been benchmarked.

## Verification

The Node suite covers navigation, normalized seeds, both resolutions, malformed inputs, cancellation, fallback decoders, address limits and standalone synchronization.

For browser checks, open each edition in Chromium. Cycle tabs with the keyboard, import an image, switch resolutions during encoding and reopen the exported TXT. Check that the canvas matches, the status clears and the console shows no CSP violations. Photo resampling may vary between browsers.

## Credits and resource provenance

The supplied gallery credits Jonathan Basile’s *Babel Image Archives* and Jorge Luis Borges’s short story *The Library of Babel* as inspirations. This is an independent project. [Babel Image Archives](https://babelia.libraryofbabel.info/)

The favicon and inline SVG control icons come from the supplied HTML. It specifies no separate creator or license for those graphics. The interface uses system fonts, CSS gradients and locally generated images. No external fonts, image packs, scripts or stylesheets are bundled.

## License

Babylon Gallery is distributed under the [MIT License](LICENSE). Keep the copyright and permission notice with copies of the software.
