import { initDigital } from '../src/sections/digital/digital.js';

initDigital(document.getElementById('digital-experience')).then((scene) => {
  if (import.meta.env?.DEV) window.__digital = scene; // testing only
});
