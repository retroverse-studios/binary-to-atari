# Binary to Atari

*What does your binary look, sound and play like on an Atari?*

Any file, drawn with the Atari 2600's colours and sprite rules (Look), played through its TIA sound chip (Listen), and rolled up a TV screen in time with the sound (Watch). A Retroverse Studios project. It converts; it never runs the file.

| Path | What it is |
| --- | --- |
| `SPEC.md` | Brief, spec, roadmap and future work |
| `images/architecture.svg` | Architecture diagram (PNG copy beside it) |
| `prototype/index.html` | The prototype page, one self-contained file. Open it in a browser |
| `prototype/src/page.tpl.html` | The page's source: markup, styles and script, with placeholders for the data |
| `prototype/src/build.py` | Fills the placeholders and writes `prototype/index.html` |
| `prototype/src/data/` | NTSC and PAL palettes and the opcode table (from 6502.ts, MIT), and the sample cart |
| `prototype/src/extract_6502ts.js` | Regenerates the palettes and opcode table from 6502.ts |
| `prototype/src/make_sample_cart.py` | Assembles the made-up 4K sample cart |

Edit `page.tpl.html`, then run `python3 build.py` in `prototype/src`.

The TIA sound code in the page is a port of 6502.ts's `PCMChannel` (MIT, Christian Speckner). Saving files uses the browser's normal download when the page is opened on its own. Watch recordings are WebM from the browser's MediaRecorder; remux with `ffmpeg -i in.webm -c copy out.webm` to give them a duration.

## Who made this, and how

I have followed the Atari 2600 scene for years and I am not an expert on this machine. The people who worked out the hardware, wrote the emulators and shared what they knew are.

The spec, the code and the words here were written by generative AI models under my direction. [`AI-USE.md`](AI-USE.md) has the details.

## Licence

[MIT](LICENSE). This project is not made or approved by Atari.
