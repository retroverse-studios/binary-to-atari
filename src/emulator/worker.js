// The emulator's worker: 6502.ts's emulation core (MIT), which runs the console in the
// background. It follows worker/src/rpc.ts and worker/src/main/stellerator.ts in the 6502.ts
// repository, which npm does not ship as a ready script, as Cartwright's emulator.worker.ts does.
// src/build.mjs bundles it on its own and packs it into the page; the page starts it from a
// blob: URL when someone first presses "Play it here".
import { RpcProvider } from 'worker-rpc';
import * as backendModule from '6502.ts/lib/web/stella/service/worker/EmulationBackend';

// The package has only a default export, which bundlers wrap in different ways.
const unwrap = (m) => { let v = m; while (typeof v !== 'function' && v && 'default' in v) v = v.default; return v; };
const EmulationBackend = unwrap(backendModule);

let port = null, portPending = null;
const rpc = new RpcProvider((message, transfer) => {
  if (port) port.postMessage(message, transfer ?? []); else postMessage(message, transfer);
  if (portPending) { port = portPending; port.onmessage = (e) => rpc.dispatch(e.data); }
  portPending = null;
});
self.onmessage = (e) => { if (!port) rpc.dispatch(e.data); };
rpc.registerRpcHandler('/use-port', (p) => {
  if (!(port || portPending)) { portPending = p; return Promise.resolve(); }
  return Promise.reject('RPC already switched to message port');
});
new EmulationBackend(rpc).startup();
