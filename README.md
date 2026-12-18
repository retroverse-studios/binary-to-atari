# Binary to Atari

*What does your binary look, sound and play like on an Atari?*

Any file, drawn with the Atari 2600's colours and sprite rules (Look), played through its TIA sound chip (Listen), and rolled up a TV screen in time with the sound (Watch). A Retroverse Studios project. It converts; it never runs the file.

**[Open Binary to Atari](https://binary-to-atari.retroverse.studio/)**, or download the page from there and use it with your internet switched off. Your file stays on your computer: there is no upload and no server, and the page carries a rule that makes the browser refuse to send anything.

## Building it

You need Node.

```
make          # site/index.html, and site/binary-to-atari.html to download
make test     # opens the page in Chrome with no window and tries every view
make serve    # http://localhost:8601
```

| Path | What it is |
| --- | --- |
| [`docs/spec.md`](docs/spec.md) | Brief, spec, roadmap and future work |
| [`page/page.html`](page/page.html) | The page's markup and styles. `site/` is built from it |
| [`src/app.js`](src/app.js) | The page's code: reading the file, the pictures, the TIA synth, Watch and export |
| [`src/tables.js`](src/tables.js) | The NTSC and PAL palettes and the 6502 opcode table, taken from 6502.ts |
| [`src/build.mjs`](src/build.mjs) | Bundles it all into one HTML file, with the licence texts at its foot |
| [`samples/`](samples/) | The made-up 4K sample cart; [`tools/make-sample-cart.py`](tools/make-sample-cart.py) assembles it |
| [`tools/test-page.mjs`](tools/test-page.mjs) | The browser test behind `make test` |
| [`JOURNAL.md`](JOURNAL.md) | What was asked, tried and decided |

The TIA sound code is a port of 6502.ts's `PCMChannel` (MIT, Christian Speckner). Watch recordings are WebM from the browser's MediaRecorder; remux with `ffmpeg -i in.webm -c copy out.webm` to give them a duration.

## Who made this, and how

I have followed the Atari 2600 scene for years and I am not an expert on this machine. The people who worked out the hardware, wrote the emulators and shared what they knew are.

The spec, the code and the words here were written by generative AI models under my direction. [`AI-USE.md`](AI-USE.md) has the details.

## Licence

[MIT](LICENSE). This project is not made or approved by Atari.
