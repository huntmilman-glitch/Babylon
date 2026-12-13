# Babylon Gallery

![Babylon Gallery showing a generated mountain lake at 512 × 512 with its BV1 address visible](./assets/preview.png)

[Open Babylon Gallery](https://huntmilman-glitch.github.io/Babylon/)

Explore images at 64 × 64 or 512 × 512 pixels. Enter a name, choose a photo, or open a saved address. Use the arrow keys to visit neighboring frames.

Photos stay in your browser. A photo address contains the resized pixels, so sharing it also shares the image.

For offline use, download [index.html](./index.html) with **Download raw file** and open it in your browser.

## How it works

A name is trimmed, normalized with Unicode NFKC and lowercased using English rules. The gallery prefixes it with `name:` and hashes it to seed a repeatable pattern of colored noise. Low resolution samples the 512 × 512 image without smoothing.

- **Random room** — Left and Right subtract or add one to a 128-bit room number, wrapping at either end. Each number seeds a new noise pattern.
- **Photo** — The arrows treat the current grid’s RGB bytes as one big-endian number and subtract or add the repeating byte sequence 73, 113, 151. Carries pass between bytes. Stepping back at the same resolution restores the pixels. This also applies to named images and raw pixel addresses.

In a BV1 address, **L** means 64 × 64 and **H** means 512 × 512. **S** stores a UTF-8 seed, **R** stores RGB bytes in row order, and **Z** stores those same bytes compressed with DEFLATE. The payload uses unpadded Base64url. The gallery also accepts hexadecimal RGB, six digits per pixel.

## How the code is organized

[The single HTML file](./index.html) contains the styles, controls and JavaScript. The script starts with image generation and Canvas helpers, then handles address encoding and room state. The final sections connect the controls and export actions. The preview PNG is used only for documentation and link previews.

Inspired by Jonathan Basile’s [Babel Image Archives](https://babelia.libraryofbabel.info/) and Jorge Luis Borges’s *The Library of Babel*.

[MIT License](./LICENSE)
