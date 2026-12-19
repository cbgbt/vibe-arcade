// Every script file of the game is loaded by index.html, and each file index.html names exists.
// A file missing from index.html leaves part of the KB namespace undefined (KB.anim, KB.render.update) at run time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..');
const listed = [...readFileSync(join(dir, 'index.html'), 'utf8').matchAll(/<script[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]);

test('index.html loads every .js file of the game', () => {
  const files = readdirSync(dir).filter((f) => f.endsWith('.js'));
  assert.deepEqual(files.filter((f) => !listed.includes(f)), []);
});

test('every script named in index.html exists', () => {
  assert.deepEqual(listed.filter((f) => !existsSync(join(dir, f))), []);
});
