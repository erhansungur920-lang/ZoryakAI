'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('Electron security settings and encrypted secret storage are present', () => {
  const main = fs.readFileSync('main.cjs', 'utf8');
  assert.match(main, /contextIsolation:\s*true/);
  assert.match(main, /nodeIntegration:\s*false/);
  assert.match(main, /sandbox:\s*true/);
  assert.match(main, /safeStorage\.encryptString/);
});

test('Gemini and image generation providers are configured', () => {
  const main = fs.readFileSync('main.cjs', 'utf8');
  assert.match(main, /v1beta\/interactions/);
  assert.match(main, /store:\s*false/);
  assert.match(main, /flux-1-schnell/);
});
