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

## From the command line

The same readings for one file or a whole folder, with Node (and ffmpeg for video):

```
node cli/binary-to-atari.mjs look game.bin --each           # a PNG for each piece
node cli/binary-to-atari.mjs listen game.bin --listen ops --scale-to major --json
node cli/binary-to-atari.mjs watch game.bin --seconds 30 --curve
node cli/binary-to-atari.mjs sheet my-roms/ -o sheet.png    # one picture of every file
node cli/binary-to-atari.mjs rom game.bin                   # a 2600 cartridge that plays the conversion
node cli/binary-to-atari.mjs postcard game.bin              # one picture to post
```

Run it with no arguments for every option. `npm link` puts it on your path as `binary-to-atari`.

| Path | What it is |
| --- | --- |
| [`docs/spec.md`](docs/spec.md) | Brief, spec, roadmap and future work |
| [`page/page.html`](page/page.html) | The page's markup and styles. `site/` is built from it |
| [`src/core/`](src/core/) | Reading the file, bank schemes, the trace, the pictures, the register lists, remix, the TIA synth, the Watch screen and the cartridge builder. No page code, so the tests and the CLI use it too |
| [`src/app.js`](src/app.js) | The page's code: the controls, playback, compare, saving |
| [`src/video.js`](src/video.js), [`src/gif.js`](src/gif.js) | Saving Watch as a video or a GIF |
| [`src/emulator/`](src/emulator/) | The emulator that plays a saved cartridge on the page (6502.ts's Stellerator), packed into the page by the build |
| [`cli/`](cli/) | The command-line tool |
| [`tools/cartridge/kernel.asm`](tools/cartridge/kernel.asm) | The program inside a saved cartridge ([`tools/build-rom-kernel.mjs`](tools/build-rom-kernel.mjs) assembles it with dasm) |
| [`src/build.mjs`](src/build.mjs) | Bundles it all into one HTML file, with the licence texts at its foot |
| [`samples/`](samples/) | The examples: Retroverse Studios' own games, a made-up sample cart ([`tools/make-sample-cart.py`](tools/make-sample-cart.py) assembles it), and everyday files made from our own material ([`tools/make-everyday.mjs`](tools/make-everyday.mjs)) |
| [`test/`](test/) | Checks of the core (against outputs recorded from the first prototype), the CLI, and saved cartridges run in an emulator |
| [`tools/test-page.mjs`](tools/test-page.mjs) | The browser test behind `make test` |
| [`JOURNAL.md`](JOURNAL.md) | What was asked, tried and decided |

The TIA sound code is a port of 6502.ts's `PCMChannel` (MIT, Christian Speckner). *Play it here* runs a saved cartridge in Stellerator, 6502.ts's emulator. Video uses mp4-muxer and webm-muxer, and GIFs gifenc (all MIT).

## Who made this, and how

I have followed the Atari 2600 scene for years and I am not an expert on this machine. The people who worked out the hardware, wrote the emulators and shared what they knew are.

The spec, the code and the words here were written by generative AI models under my direction. [`AI-USE.md`](AI-USE.md) has the details.

## Licence

[MIT](LICENSE). This project is not made or approved by Atari.
