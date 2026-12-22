// The emulator's screen and sound: 6502.ts's Stellerator (MIT), which draws the console's
// picture with WebGL and plays its sound. Bundled on its own and packed into the page like the
// worker; once loaded it leaves the class on `self` for src/app.js to use.
import { Stellerator } from '6502.ts/lib/web/embedded/stellerator/Stellerator';
self.Stellerator6502 = Stellerator;
