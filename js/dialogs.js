// Toasts and dialogs: the two ways the app speaks outside the screen.
//
// Their own module so that a screen can raise one without importing the
// shell -- ui.js, sync.js and every screen all talk through here.

import { esc } from './fmt.js';
import { T } from './i18n.js';
import { attachSheet } from './sheet.js';

let toastTimer = null;

export function toast(message, undoable = false) {
	const el = document.getElementById('toast');
	el.classList.remove('ask');
	el.innerHTML = `<span>${esc(message)}</span>` +
		(undoable ? `<button type="button" data-act="undo">${T('Undo')}</button>` : '');
	el.hidden = false;
	clearTimeout(toastTimer);
	toastTimer = setTimeout(() => { el.hidden = true; }, 3600);
}

/**
 * A toast that asks something: the caller's markup, its buttons carrying
 * their own data-act, left up long enough to be read and answered. It is
 * never in the way -- ignored, it goes, and whatever it offered is still
 * to be found where it belongs.
 */
export function toastAsk(html, ms = 9000) {
	const el = document.getElementById('toast');
	el.classList.add('ask');
	el.innerHTML = html;
	el.hidden = false;
	clearTimeout(toastTimer);
	toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}

/** Put the toast away now: an ask that has been answered. */
export function hideToast() {
	const el = document.getElementById('toast');
	clearTimeout(toastTimer);
	el.hidden = true;
}

/* ------------------------------------------------------------------ *
 * dialogs
 * ------------------------------------------------------------------ */

/**
 * `onDismiss` fires when the dialog is put away without an answer -- the
 * backdrop, Escape, or a plain Close button. A caller that was holding
 * work while the question was on screen (the sync conflict) uses it to
 * let go; the buttons that *are* answers call closeDialog() directly
 * and never trigger it.
 */
let dialogDismiss = null;   // the open dialog's onDismiss, for Escape
// `onGone` fires however the dialog goes -- answered, dismissed, replaced,
// or closed by something else entirely (the tour closes whatever is up).
// A hold on the screen let go only on dismiss leaked through every other
// way, and kept the sync's question parked for the session (2026-12-27).
let dialogGone = null;
let dialogOpener = null;    // where focus returns when the last dialog closes

/** Still there, and still something focus can actually land on.
 *  `offsetParent` is null for anything display:none or inside it, which
 *  is what a closed menu does to the button that was clicked in it. */
function focusable(el) {
	return !!el && el.isConnected && !el.hidden && !el.disabled && el.offsetParent !== null;
}

/** The page behind the veil, out of the tab order and the screen
 *  reader's reach while a dialog is the whole interface. The phone's
 *  section bar stands outside .shell, and is just as much behind it. */
function veilShell(on) {
	for (const el of document.querySelectorAll('.shell, #tabbar')) {
		if ('inert' in el) el.inert = on;
	}
}

/**
 * Name the dialog after its own heading, so a screen reader announces
 * "Bring in this file?" rather than "dialog". Headings are written into
 * the HTML by every caller; the first one is given an id if it has
 * none, and the host points at it. A dialog without one falls back to
 * saying it is a dialog, which is at least not wrong.
 */
let headingSeq = 0;
function nameDialog(host) {
	const heading = host.querySelector('h2, .dialog-title');
	if (!heading) {
		host.removeAttribute('aria-labelledby');
		return;
	}
	if (!heading.id) heading.id = `dialog-title-${++headingSeq}`;
	host.setAttribute('aria-labelledby', heading.id);
}

/* ------------------------------------------------------------------ *
 * Holding the screen
 * ------------------------------------------------------------------ *
 *
 * Two things can want the first moment of a load at once: the release
 * notes, which a new version shows once, and the sync's "two copies of
 * your inventory", which arrives whenever the answer from the server
 * does. A dialog opened over another replaces it, so the notes used to
 * flash up and vanish under the question -- and the notes are then
 * marked read, so they were gone for good.
 *
 * So whatever owns the moment says so, and anything that would open
 * over it waits its turn instead.
 */
let claims = 0;
const waiting = [];

/** Hold the screen. Returns the way to let it go; calling it twice is
 *  the same as calling it once. */
export function holdScreen() {
	claims++;
	let done = false;
	return () => {
		if (done) return;
		done = true;
		claims = Math.max(0, claims - 1);
		settle();
	};
}

// A waiter's turn comes when nothing holds the screen and no dialog is
// up -- and only once the code that closed the last one has finished:
// closing one dialog to open the next let the waiting question in
// between the two, and the next wrote over it (2026-12-27). One at a
// time, since the first may well open a dialog of its own.
const dialogUp = () => {
	const host = typeof document === 'undefined' ? null : document.getElementById('dialog');
	return !!host && !host.hidden;
};
function settle() {
	if (!waiting.length) return;
	Promise.resolve().then(() => {
		if (claims || !waiting.length || dialogUp()) return;
		const fn = waiting.shift();
		try { fn(); } catch { /* one waiter's fault is not another's */ }
		settle();
	});
}

/** Run this now, or as soon as nothing is holding the screen or up on it. */
export function whenScreenFree(fn) {
	if (!claims && !waiting.length && !dialogUp()) return fn();
	waiting.push(fn);
	return undefined;
}

export function openDialog(html, { onDismiss = null, onGone = null } = {}) {
	const host = document.getElementById('dialog');
	// A dialog opened over another replaces it, which dismisses the
	// first in every sense -- anything it was holding gets let go, and
	// the opener recorded then is still where focus belongs at the end.
	if (!host.hidden) {
		const prev = dialogDismiss;
		const gone = dialogGone;
		dialogDismiss = null;
		dialogGone = null;
		if (prev) prev();
		if (gone) gone();
	} else {
		dialogOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		veilShell(true);
		document.dispatchEvent(new CustomEvent('dialog-toggle', { detail: { open: true } }));
	}
	host.innerHTML = `<div class="dialog-box">${html}</div>`;
	host.hidden = false;
	nameDialog(host);
	dialogDismiss = onDismiss;
	dialogGone = onGone;
	// On a phone a dialog is a sheet at the bottom edge, and the bar
	// across the top of it is how a thumb opens it out or puts it away.
	attachSheet(host.firstElementChild, { onDismiss: dismissDialog });
	host.onclick = evt => {
		if (evt.target === host || evt.target.hasAttribute('data-close')) dismissDialog();
	};
	// A keyboard arrives inside the dialog, not stranded behind it.
	// Callers that want a specific field focused (the build picker's
	// search) focus it themselves afterwards and simply win.
	//
	// preventScroll, because in a long dialog the first focusable thing
	// is often the Close button at the very bottom -- focusing it
	// scrolled the box past its own heading, so What's New opened
	// half-way down itself. The sheet's own grab bar is not an answer to
	// anything and is skipped, or it would take the focus from the
	// search box every dialog that has one wants.
	const first = host.querySelector('input, select, textarea, button:not(.sheet-grab)');
	if (first) first.focus({ preventScroll: true });
	return host;
}

export function closeDialog() {
	const host = document.getElementById('dialog');
	host.hidden = true;
	host.innerHTML = '';
	host.removeAttribute('aria-labelledby');
	const gone = dialogGone;
	dialogDismiss = null;
	dialogGone = null;
	veilShell(false);
	document.dispatchEvent(new CustomEvent('dialog-toggle', { detail: { open: false } }));
	// Focus goes back where it came from, so Escape does not dump a
	// keyboard user at the top of the page.
	//
	// Being in the document is not enough to be focusable: everything
	// opened from the More menu is opened from a button the menu then
	// hides, and .focus() on a hidden element quietly does nothing --
	// which is how Escape out of Export used to land on <body> after
	// all. So the menu's own button stands in for the item chosen from
	// it, and the masthead for anything else that has gone away.
	const back = focusable(dialogOpener)
		? dialogOpener
		: (dialogOpener && dialogOpener.closest('#more-menu') && focusable(document.querySelector('[data-act="more"]'))
			? document.querySelector('[data-act="more"]')
			: null);
	if (back) back.focus();
	dialogOpener = null;
	if (gone) gone();
	settle();
}

/** Close without an answer: the backdrop, a Close button, or Escape. */
export function dismissDialog() {
	const onDismiss = dialogDismiss;
	closeDialog();
	if (onDismiss) onDismiss();
}

