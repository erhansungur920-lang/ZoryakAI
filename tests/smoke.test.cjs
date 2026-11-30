'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const main = fs.readFileSync('main.cjs', 'utf8');
const preload = fs.readFileSync('preload.cjs', 'utf8');
const renderer = fs.readFileSync('renderer.js', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));

test('Electron security and encrypted settings are enabled', () => {
  assert.match(main, /contextIsolation:\s*true/);
  assert.match(main, /nodeIntegration:\s*false/);
  assert.match(main, /sandbox:\s*true/);
  assert.match(main, /safeStorage\.encryptString/);
  assert.match(main, /safeStorage\.decryptString/);
});

test('Gemini text and image providers remain configured', () => {
  assert.match(main, /v1beta\/interactions/);
  assert.match(main, /store:\s*false/);
  assert.match(main, /flux-1-schnell/);
});

test('ZARVIS uses the Gemini Live bidirectional audio socket', () => {
  assert.match(main, /gemini-3\.1-flash-live-preview/);
  assert.match(main, /BidiGenerateContent/);
  assert.match(main, /audio\/pcm;rate=16000/);
  assert.match(main, /inputAudioTranscription/);
  assert.match(main, /outputAudioTranscription/);
  assert.match(main, /safeStorage/);
});

test('ZARVIS UI has selectable voice, live orb, date and microphone controls', () => {
  assert.match(html, /ZARVIS/);
  assert.match(html, /voiceNameQuick/);
  assert.match(html, /zarvisOrb/);
  assert.match(html, /voiceStart/);
  assert.match(html, /clockDate/);
  assert.match(renderer, /getUserMedia/);
  assert.match(renderer, /createScriptProcessor/);
  assert.match(renderer, /24000/);
});

test('Windows build includes the UI assets and WebSocket runtime dependency', () => {
  assert.equal(pkg.dependencies.ws, '8.18.3');
  for (const file of ['main.cjs', 'preload.cjs', 'renderer.js', 'index.html', 'app.css']) {
    assert.ok(pkg.build.files.includes(file), file + ' is not packaged');
  }
});
