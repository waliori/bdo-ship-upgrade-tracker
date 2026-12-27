// A profile other than Main is not synced, and the masthead says so where
// "Synced" would be -- in the chip's warning colours, and again after the
// language changes (which repaints the masthead and used to clear it).
// A small grey "sync off" was read as synced.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ui = fs.readFileSync(new URL('../js/ui.js', import.meta.url), 'utf8');

test('a non-Main profile says it is not synced, in the warning chip, and keeps saying it', () => {
	const fn = ui.slice(ui.indexOf('function paintProfileChip'), ui.indexOf('function paintProfileChip') + 600);
	assert.match(fn, /account-chip error/);
	assert.match(fn, /Not synced — this profile stays on this browser/);
	const lang = ui.slice(ui.indexOf('async function chooseLang'), ui.indexOf('async function chooseLang') + 900);
	assert.match(lang, /repaintMasthead\(\);\s*paintProfileChip\(\);/);
});
