// Builds the models off the main thread so the page never stutters while it loads.
import { MODELS } from './shapes.js';
onmessage = ({ data: quality }) => {
  const out = {}, move = [];
  for (const [name, build] of Object.entries(MODELS)) out[name] = build(quality);
  const walk = (o) => { for (const v of Object.values(o)) ArrayBuffer.isView(v) ? move.push(v.buffer) : walk(v); };
  walk(out); postMessage(out, move);
};
