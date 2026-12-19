# Binary to Atari

*What does your binary look, sound and play like on an Atari?*

Any file, drawn with the Atari 2600's colours and sprite rules (Look), played through its TIA sound chip (Listen), and rolled up a TV screen in time with the sound (Watch). A Retroverse Studios project. It converts; it never runs the file.

**[Open Binary to Atari](https://binary-to-atari.retroverse.studio/)**, or download the page from there and use it with your internet switched off. Your file stays on your computer: there is no upload and no server, and the page carries a rule that makes the browser refuse to send anything.

## Building it

You need Node.

```
make          # site/index.html, and site/binary-to-atari.html to download
make test     # checks the core, then tries every view and every save in Chrome
make serve    # http://localhost:8601
make pages    # the spec, journal and AI statement as pages of the site (needs ../landing-kit and pandoc)
```

| Path | What it is |
| --- | --- |
| [`docs/spec.md`](docs/spec.md) | Brief, spec, roadmap and future work |
| [`page/page.html`](page/page.html) | The page's markup and styles. `site/` is built from it |
| [`src/core/`](src/core/) | Reading the file, the 6502 decode, the pictures, the register lists and the TIA synth. No page code, so tests (and a CLI later) can use it |
| [`src/app.js`](src/app.js) | The page's code: the controls, playback, compare, saving |
| [`src/screen.js`](src/screen.js), [`src/video.js`](src/video.js), [`src/gif.js`](src/gif.js) | The Watch screen looks, and saving it as a video or a GIF |
| [`src/build.mjs`](src/build.mjs) | Bundles it all into one HTML file, with the licence texts at its foot |
| [`samples/`](samples/) | The example carts: Retroverse Studios' own games and a made-up sample ([`tools/make-sample-cart.py`](tools/make-sample-cart.py) assembles it) |
| [`test/`](test/) | Checks of the core, against outputs recorded from the first prototype |
| [`tools/test-page.mjs`](tools/test-page.mjs) | The browser test behind `make test` |
| [`JOURNAL.md`](JOURNAL.md) | What was asked, tried and decided |

The TIA sound code is a port of 6502.ts's `PCMChannel` (MIT, Christian Speckner). Video uses mp4-muxer and webm-muxer, and GIFs gifenc (all MIT).

## Who made this, and how

I have followed the Atari 2600 scene for years and I am not an expert on this machine. The people who worked out the hardware, wrote the emulators and shared what they knew are.

The spec, the code and the words here were written by generative AI models under my direction. [`AI-USE.md`](AI-USE.md) has the details.

## Licence

[MIT](LICENSE). This project is not made or approved by Atari.
