import { readFileSync, writeFileSync } from 'node:fs';
import { zipSync } from 'fflate';

// Use an explicit list so a rebuild can never bundle unrelated local files.
const files = [
  'manifest.json',
  'outbox.js',
  'captions.js',
  'lecture.js',
  'canvas.js',
  'bridge.js',
  'receive.js',
];
const sources = Object.fromEntries(files.map((name) => [name, readFileSync('canvas-extension/' + name)]));
writeFileSync('public/assets/night-canvas.zip', zipSync(sources, { mtime: new Date(2026, 0, 1) }));
