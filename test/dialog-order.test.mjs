// Who gets the first moment of a load.
//
// Two things can want it at once: the release notes, which a new
// version shows once and then marks read, and the sync's "two copies of
// your inventory", which arrives whenever the server answers. A dialog
// opened over another replaces it, so the notes used to flash up and
// vanish -- and being marked read, they were gone for good.
//
// What can go wrong: a question that opens over the notes, a question
// that never opens at all because nothing released the screen, and a
// release that fires the waiting question twice.

import test from 'node:test';
import assert from 'node:assert/strict';

import { holdScreen, whenScreenFree, openDialog, closeDialog } from '../js/dialogs.js';

// A waiter's turn comes once the code that let go has finished.
const settled = () => new Promise(r => setTimeout(r, 0));

test('a question raised while the screen is held waits, and is asked when it is let go', async () => {
	const asked = [];
	const free = holdScreen();
	whenScreenFree(() => asked.push('two copies'));
	assert.deepEqual(asked, [], 'the notes are still up: nothing over them');
	free();
	await settled();
	assert.deepEqual(asked, ['two copies'], 'and the moment they close, the question is asked');
});

test('with nothing holding the screen a question is asked at once', async () => {
	const asked = [];
	whenScreenFree(() => asked.push('now'));
	assert.deepEqual(asked, ['now']);
});

test('letting go twice asks the question once', async () => {
	const asked = [];
	const free = holdScreen();
	whenScreenFree(() => asked.push('two copies'));
	free();
	free();
	await settled();
	assert.deepEqual(asked, ['two copies']);
});

test('two holds mean two lettings-go before anything is asked', async () => {
	const asked = [];
	const a = holdScreen();
	const b = holdScreen();
	whenScreenFree(() => asked.push('two copies'));
	a();
	await settled();
	assert.deepEqual(asked, [], 'one of the two has let go');
	b();
	await settled();
	assert.deepEqual(asked, ['two copies']);
});

test('a waiter that throws does not take the next one down with it', async () => {
	const asked = [];
	const free = holdScreen();
	whenScreenFree(() => { throw new Error('the first one is broken'); });
	whenScreenFree(() => asked.push('the second'));
	free();
	await settled();
	assert.deepEqual(asked, ['the second']);
});

test('a hold tied to a dialog is let go however the dialog closes, not only on dismiss', async () => {
	// What's New closed by "Show me around" is closed, not dismissed; the
	// hold leaked and the sync's question waited for the whole session.
	const host = { hidden: true, innerHTML: '', firstElementChild: null, querySelector: () => null, setAttribute() {}, removeAttribute() {} };
	globalThis.document = { getElementById: () => host, querySelector: () => null, querySelectorAll: () => [], dispatchEvent() {}, activeElement: null };
	globalThis.HTMLElement ??= class {};
	const asked = [];
	const free = holdScreen();
	openDialog('<h2>notes</h2>', { onGone: free });
	whenScreenFree(() => asked.push('two copies'));
	closeDialog();
	await settled();
	assert.deepEqual(asked, ['two copies']);
});

test('one dialog closed to open the next: the waiting question comes after both, and is not written over', async () => {
	const host = { hidden: true, innerHTML: '', firstElementChild: null, querySelector: () => null, setAttribute() {}, removeAttribute() {} };
	globalThis.document = { getElementById: () => host, querySelector: () => null, querySelectorAll: () => [], dispatchEvent() {}, activeElement: null };
	const free = holdScreen();
	openDialog('<h2>notes</h2>', { onGone: free });
	whenScreenFree(() => openDialog('<h2>two copies</h2>'));
	closeDialog();
	openDialog('<h2>the picker</h2>');
	await settled();
	assert.match(host.innerHTML, /the picker/, 'not over what the sailor just opened');
	closeDialog();
	await settled();
	assert.match(host.innerHTML, /two copies/, 'and asked once that is done with');
	closeDialog();
});
