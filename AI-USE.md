# How AI is used to make Binary to Atari

Some people in the Atari 2600 scene would rather not use or support things made with AI. This page is here so they can decide with the facts in front of them. It will be updated as the work goes on.

## What generative AI models did

- **Spec.** Wrote the brief and spec ([`SPEC.md`](SPEC.md)) from a conversation with me, and drew the architecture diagram. Proposed most of the ways the bytes are read: the colour map, the sprite strip, TV frames, the register stream, opcode music and the rolling Watch picture.
- **Code.** Wrote all of it: the prototype page, its build script, the script that pulls data out of 6502.ts, and the TIA sound code, which is a port of 6502.ts's own.
- **Sample cart.** Wrote the made-up 4K sample cartridge and drew its ship, face, runner and digit graphics, as code.
- **Text.** Wrote the page, the README and this file.
- **Research.** Searched for existing tools and for clashes with the name.

## What I did

I had the idea of turning a program into a picture and a sound, and chose to make it about the Atari 2600 only: any file, seen and heard the way a 2600 would show and play it. I chose the name and the tagline, asked for the third view (Watch) and the CRT looks, and ruled out running the file in an emulator, since plenty of emulators already play ROMs. [`JOURNAL.md`](JOURNAL.md) records the decisions as they happen.

## What AI did not make

The tools and the knowledge they rest on:

- [6502.ts](https://github.com/6502ts/6502.ts) by Christian Speckner (MIT): the NTSC and PAL palettes, the 6502 opcode table, and the TIA sound code that this project's synth is ported from.
- The note tuning follows Stolberg's frequency guide, and the drum settings follow Paul Slocum's sound guide, as used in my earlier tool Cartwright.
- The Hilbert-curve layout for pictures of files comes from Aldo Cortesi's work behind [binvis.io](https://binvis.io/).
- How the TIA draws the playfield, the players and its sound comes from the people who took the chip apart and wrote it down.

No ROMs are included. The sample cart is made up and is not a game.

## How the work is checked

I check the work by using it: opening files in the page, looking at the pictures and listening to the sound. I do not review the code line by line; the automated checks below do that job.

There are no automated checks in the repo yet. In the first session the model ran the page in a browser with no window, opened the sample cart and one of my own cartridges in all three views, and recorded a video. The TIA sound code has since been compared with 6502.ts's source, line by line, by a model.

Mistakes may remain. If you find one, please [open an issue](https://github.com/retroverse-studios/binary-to-atari/issues) or send a pull request.

## The project history

The idea, spec and prototype were made in a conversation on the web before the folder was under git, so the first commit holds all three at once. Later commits a model helped with carry a co-author line. Treat the whole project as made with AI help.

More of this kind of work is at [2600.retroverse.studio](https://2600.retroverse.studio/) and [worlds.retroverse.studio](https://worlds.retroverse.studio/), and the way of working is the subject of the book [*Design the Game, Direct the AI*](https://michael-borck.github.io/design-the-game-direct-ai/).
