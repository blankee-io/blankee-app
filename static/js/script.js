// General Functions

// ═══════════════════════════════════════════════════════════════
// INLINE DUPLICATE CATEGORY NAME CHECK
// ═══════════════════════════════════════════════════════════════

/**
 * Check if a category name already exists and show/hide an inline warning.
 * Works with both <input> elements and contenteditable elements.
 *
 * The warning div is placed ABOVE the input field:
 * - Inside modal content containers: prepended as first child
 * - Outside flex-row containers: inserted before them
 * - Default: inserted before the input itself
 *
 * @param {HTMLElement} inputEl       - The input or contenteditable element
 * @param {Array}       categories    - Array of { id, name, is_auto_adjustment, ... }
 * @param {Object}      [opts]        - Options
 * @param {string|number} [opts.excludeId] - Category ID to exclude (for renames)
 * @returns {boolean} true if a duplicate exists
 */
function checkCategoryDuplicate(inputEl, categories, opts) {
    opts = opts || {};
    var name = (inputEl.value !== undefined ? inputEl.value : inputEl.textContent || '').trim().toLowerCase();

    // Get or create the warning element
    var warningEl = inputEl._dupWarning;
    if (!warningEl) {
        warningEl = document.createElement('div');
        warningEl.className = 'duplicate-name-warning';
        warningEl.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> <span>A category with this name already exists.</span>';

        // Place warning floating ABOVE the input using absolute positioning.
        // Ensure the input's offset parent can anchor the warning.
        var posParent = inputEl.closest(
            '.category-edit-modal-content, .manage-cat-input-container, ' +
            '.floating-input-container, .category-input-wrapper'
        ) || inputEl.parentNode;
        if (posParent && getComputedStyle(posParent).position === 'static') {
            posParent.style.position = 'relative';
        }
        // Insert inside the positioned parent
        posParent.appendChild(warningEl);
        inputEl._dupWarning = warningEl;
    }

    if (!name) {
        warningEl.classList.remove('visible');
        return false;
    }

    var isDuplicate = false;
    for (var i = 0; i < categories.length; i++) {
        var cat = categories[i];
        if (opts.excludeId && String(cat.id) === String(opts.excludeId)) continue;
        if ((cat.name || '').trim().toLowerCase() === name) {
            isDuplicate = true;
            break;
        }
    }

    if (isDuplicate) {
        warningEl.classList.add('visible');
    } else {
        warningEl.classList.remove('visible');
    }
    return isDuplicate;
}

/**
 * Attach a live duplicate-check listener to an input element.
 * Returns an object with a .check() method for manual re-checks.
 *
 * @param {HTMLElement} inputEl    - The input or contenteditable element
 * @param {Function}    getCats    - Function returning the current categories array
 * @param {Object}      [opts]     - Options passed to checkCategoryDuplicate
 * @returns {{ check: Function }}
 */
function setupCategoryDuplicateCheck(inputEl, getCats, opts) {
    opts = opts || {};
    function doCheck() {
        return checkCategoryDuplicate(inputEl, getCats(), opts);
    }
    inputEl.addEventListener('input', doCheck);
    return { check: doCheck };
}

// ═══════════════════════════════════════════════════════════════
// TOAST NOTIFICATIONS
// ═══════════════════════════════════════════════════════════════

/**
 * Show a temporary toast notification.
 * @param {string} message - The message to display
 * @param {string} [type='error'] - Toast type: 'error' | 'warning' | 'info' | 'success'
 * @param {number} [duration=4000] - Auto-dismiss time in ms (0 to disable)
 */
/* ── Where a dialog grows from ───────────────────────────────────────────────
 *
 * Records the last press - a click, a tap, or Enter or Space on a focused
 * control - so a dialog that press opens can grow out of the exact spot (see
 * "Opening an overlay" below, and "Opening" in style.css).
 *
 * Capture phase, so it runs before the handler that opens the dialog. Pointer
 * and keyboard both, because a control reached by Tab and pressed with Enter
 * never fires a pointer event, and using a stale pointer position for it would
 * grow the dialog out of wherever the mouse happened to be left.
 *
 * Nothing here knows which dialog is about to open, or whether one is. It only
 * keeps the answer ready.
 */
var modalPress = null;   // { x, y, at } in viewport pixels and Date.now()

(function () {
    function remember(x, y) {
        modalPress = { x: x, y: y, at: Date.now() };
    }

    document.addEventListener("pointerdown", function (event) {
        remember(event.clientX, event.clientY);
    }, true);

    document.addEventListener("keydown", function (event) {
        if (event.key !== "Enter" && event.key !== " ") { return; }
        var el = document.activeElement;
        if (!el || !el.getBoundingClientRect) { return; }
        var r = el.getBoundingClientRect();
        if (!r.width && !r.height) { return; }
        remember(r.left + r.width / 2, r.top + r.height / 2);
    }, true);
})();

/* ── Closing an overlay ──────────────────────────────────────────────────────
 *
 * An element set to display:none is gone on the same frame, so there is no
 * moment left in which to animate it out. This watches for an overlay being
 * hidden, puts it straight back for the length of the animation, and hides it
 * again when that finishes - see "Closing" in style.css for the animation.
 *
 * Centrally rather than at each call site because there are 99 of those across
 * a dozen files, and they hide overlays every way there is: an inline display,
 * a class coming off, a parent changing. Comparing the computed display before
 * and after covers all three, and nothing that closes an overlay had to learn
 * a new way to do it.
 *
 * It is the opening played backwards (2026-10-31): a dialog that grew out of
 * a press shrinks back into that same spot over the same 420ms, and one that
 * opened by itself shrinks a little into its centre over the same 160ms it
 * took to arrive. Every dialog closes this way; none animates its own exit.
 *
 * Two things worth knowing:
 *
 * For the moment the animation runs, the element is still display:flex. Eight
 * places in the app read that back, all of them asking "is this open?" before
 * an Escape or an outside click closes it. The worst that happens is a second
 * close arriving during the first, which the phase guard below ignores.
 *
 * Re-opening an overlay inside those same moments is not detected, and it will
 * finish closing. It is a rare thing to do and the outcome is the one the code
 * asked for; catching it would mean telling our own writes apart from everyone
 * else's on the same attribute, for a case nobody hits.
 */
(function () {
    var SHEETS = ".modal, .footer-modal, .dashboard-d-modal, .modal-setup-profile," +
                 ".category-edit-modal, .center-modal-overlay, .test-purchase-modal," +
                 ".category-input-overlay";
    var CLOSE_MS = 160;          // modal-sheet-out in style.css
    var PRESS_CLOSE_MS = 420;    // modal-press-sheet-out

    function playOut(el) {
        // Exactly what the closing code left inline, so it can be put back
        // rather than guessed at: "none" when it hid the element itself, and
        // "" when it took a class off instead.
        var priorInline = el.style.display;
        var shown = el.__modalShown;

        el.__modalPhase = "closing";
        el.style.display = shown;

        // The dialog that was showing, held on screen with its sheet. Week,
        // Month and Categories keep several dialogs in one sheet and hide the
        // one that was showing along with it, so with only the sheet put back
        // there was nothing to see close.
        var dialog = el.__dialog, dialogInline = null, dialogHeld = false;
        if (dialog && el.__dialogDisplay && el.contains(dialog)
                && getComputedStyle(dialog).display === "none") {
            dialogInline = dialog.style.display;
            dialog.style.display = el.__dialogDisplay;
            dialogHeld = true;
        }

        // Back to the press it came from, measured again where the dialog
        // is now - it may have grown or moved while it was open.
        var fromPress = el.classList.contains("modal-from-press") && el.__press;
        if (fromPress) { aimAtPress(el, el.__press); }
        el.classList.add("modal-closing");

        var timer = null;
        function finish(event) {
            // The dialog inside runs its own animation, and that bubbles here.
            if (event && event.target !== el) { return; }
            clearTimeout(timer);
            el.removeEventListener("animationend", finish);
            el.__modalPhase = "finishing";
            el.classList.remove("modal-closing");
            el.style.display = priorInline;
            if (dialogHeld) { dialog.style.display = dialogInline; }
            el.__modalShown = null;
            // Both writes above land as mutations; clear the guard after them.
            setTimeout(function () { el.__modalPhase = null; }, 0);
        }
        // Never leave an overlay stuck open because an animation did not fire -
        // reduced motion removes it entirely, and then nothing ever ends.
        timer = setTimeout(finish, (fromPress ? PRESS_CLOSE_MS : CLOSE_MS) + 260);
        el.addEventListener("animationend", finish);
    }

    // Opening an overlay. One opened by a press - within PRESS_WINDOW_MS of
    // it, which leaves room for a fetch in between - grows out of the very
    // spot that was pressed, from almost nothing (2026-10-31). One that
    // opens by itself - on load, from a timer, after a sync - has no press
    // behind it and keeps the quiet grow from its centre. A press opens one
    // dialog this way at most.
    //
    // This runs as the overlay's display changes, before the browser paints
    // it, so the dialog's position can be measured and the origin set exactly
    // in its own pixels - a tall dialog that starts at the top of the screen
    // included. offsetLeft/offsetTop rather than getBoundingClientRect: the
    // latter includes the animation's own transform, which has begun by now.
    var PRESS_WINDOW_MS = 2000;
    var DIALOGS = ".modal-content, .modal-content-center, .alert-modal-content, .center-modal-content, .modal-content-setup-profile, .modal-content-category-recommendations, .footer-modal-content, .dashboard-d-modal-content, .category-edit-modal-content, .add-credit-account-modal-content, .change-password-modal-content, .test-purchase-modal-content, .income-form-container, .expense-form-container, .ca-form-container, .convert-recurring-form-container";

    function boxWithin(el, sheet) {
        var x = 0, y = 0, n = el;
        while (n && n !== sheet) {
            x += n.offsetLeft;
            y += n.offsetTop;
            n = n.offsetParent;
        }
        if (n !== sheet) { return null; }
        var r = sheet.getBoundingClientRect();
        return {
            left: r.left + sheet.clientLeft + x - sheet.scrollLeft,
            top: r.top + sheet.clientTop + y - sheet.scrollTop
        };
    }

    // The dialog a sheet is showing: the first one in it that is not hidden.
    // Not simply the first one - Week and Month keep four in one sheet and
    // show one at a time, and the first, hidden, has no position to measure.
    function shownDialog(sheet) {
        var all = sheet.querySelectorAll(DIALOGS);
        for (var i = 0; i < all.length; i++) {
            if (getComputedStyle(all[i]).display !== "none") { return all[i]; }
        }
        return null;
    }

    // Points the dialog's transform at the press, in its own pixels. Used on
    // the way in and again on the way out (playOut), so the dialog goes back
    // to the very spot it came from.
    function aimAtPress(sheet, press) {
        var dialog = sheet.__dialog || shownDialog(sheet);
        var box = dialog && boxWithin(dialog, sheet);
        if (!box) { return false; }
        dialog.style.setProperty("--press-x", Math.round(press.x - box.left) + "px");
        dialog.style.setProperty("--press-y", Math.round(press.y - box.top) + "px");
        return true;
    }

    function opened(sheet) {
        // Which dialog is showing, for playOut to hold on screen as it closes.
        sheet.__dialog = shownDialog(sheet);
        sheet.__dialogDisplay = sheet.__dialog ? getComputedStyle(sheet.__dialog).display : null;
        sheet.classList.remove("modal-from-press");
        sheet.__press = null;
        var press = modalPress;
        if (!press || Date.now() - press.at > PRESS_WINDOW_MS) { return; }
        if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) { return; }
        if (!aimAtPress(sheet, press)) { return; }
        modalPress = null;
        sheet.__press = { x: press.x, y: press.y };
        sheet.classList.add("modal-from-press");
    }

    function inspect(el) {
        if (!el || el.__modalPhase) { return; }
        var display = getComputedStyle(el).display;
        if (display !== "none") {
            var wasShown = el.__modalShown;
            el.__modalShown = display;
            if (!wasShown) { opened(el); }
            return;
        }
        if (!el.__modalShown) { return; }   // never seen open; nothing to play

        playOut(el);
    }

    // A sheet that stays open while the dialog in it changes - Week and
    // Month switching from one "Add" dialog to another - follows along.
    function dialogChanged(dialog) {
        var sheet = dialog.closest(SHEETS);
        if (!sheet || !sheet.__modalShown || sheet.__modalPhase) { return; }
        var display = getComputedStyle(dialog).display;
        if (display === "none") { return; }
        sheet.__dialog = dialog;
        sheet.__dialogDisplay = display;
    }

    if (!window.MutationObserver) { return; }
    new MutationObserver(function (records) {
        for (var i = 0; i < records.length; i++) {
            var el = records[i].target;
            if (el.nodeType !== 1 || !el.matches) { continue; }
            if (el.matches(SHEETS)) { inspect(el); }
            else if (el.matches(DIALOGS)) { dialogChanged(el); }
        }
    }).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["style", "class"],
        subtree: true
    });
})();

function showToast(message, type, duration, opts) {
    if (type === undefined || type === null) type = 'error';
    if (duration === undefined || duration === null) duration = 4000;
    // opts.action = {label, onClick}: one button before the close, for a toast
    // that offers something to do - "Refresh" when data changed elsewhere.
    // opts.onDismiss runs when the toast is closed without the action.
    opts = opts || {};

    // Ensure container exists
    var container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        document.body.appendChild(container);
    }

    var icons = {
        error:   '<i class="fa-solid fa-circle-exclamation toast-icon"></i>',
        warning: '<i class="fa-solid fa-triangle-exclamation toast-icon"></i>',
        info:    '<i class="fa-solid fa-circle-info toast-icon"></i>',
        success: '<i class="fa-solid fa-circle-check toast-icon"></i>'
    };

    var toast = document.createElement('div');
    toast.className = 'toast toast-' + type;
    toast.innerHTML =
        (icons[type] || icons.error) +
        '<span class="toast-message">' + _escapeHtml(message) + '</span>' +
        (opts.action ? '<button type="button" class="toast-action">' + _escapeHtml(opts.action.label) + '</button>' : '') +
        '<button class="toast-close" aria-label="Close">&times;</button>';

    container.appendChild(toast);

    if (opts.action) {
        toast.querySelector('.toast-action').addEventListener('click', function() {
            _removeToast(toast);
            try { opts.action.onClick(); } catch (e) { /* the toast is gone either way */ }
        });
    }

    // Close on click
    toast.querySelector('.toast-close').addEventListener('click', function() {
        _removeToast(toast);
        if (typeof opts.onDismiss === 'function') { opts.onDismiss(); }
    });

    // Auto-dismiss
    if (duration > 0) {
        setTimeout(function() { _removeToast(toast); }, duration);
    }
}

function _escapeHtml(str) {
    var div = document.createElement('div');
    div.appendChild(document.createTextNode(str));
    return div.innerHTML;
}

function _removeToast(el) {
    if (!el || el.classList.contains('toast-removing')) return;
    el.classList.add('toast-removing');
    el.addEventListener('animationend', function() { el.remove(); });
}

/**
 * Return the icon HTML for a category based on its properties.
 * Works for income, expense, and credit account categories.
 * @param {object} cat  Category object with name, is_bundle, is_recurring, is_credit_account, is_auto_adjustment, is_interest
 * @returns {string} HTML string for the icon <i> element
 */
// For anything that goes into innerHTML and came from a person - category
// names, account labels. The icon helpers below return markup on purpose;
// the names beside them must not.
function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function getCategoryIcon(cat) {
    if (!cat) return '<i class="fa-regular fa-folder category-icon"></i>';
    if (cat.is_bundle) return '<i class="fa-regular fa-seedling category-icon"></i>';
    if (cat.is_credit_account && cat.is_recurring) return '<i class="fa-kit fa-regular-credit-card-sync category-icon"></i>';
    if (Number(cat.is_savings) === 1 && cat.is_recurring) return '<i class="fa-kit fa-regular-piggy-bank-sync-bl category-icon category-icon-flip"></i>';
    if (Number(cat.is_savings) === 1) return '<i class="fa-regular fa-piggy-bank category-icon category-icon-flip"></i>';
    if (cat.is_recurring) return '<i class="fa-regular fa-arrows-repeat category-icon"></i>';
    if (cat.is_credit_account) return '<i class="fa-regular fa-credit-card category-icon"></i>';
    if (cat.is_interest) return '<i class="fa-regular fa-percent category-icon"></i>';
    if (cat.is_auto_adjustment) return '<i class="fa-regular fa-lock category-icon"></i>';
    return '<i class="fa-regular fa-folder category-icon"></i>';
}

/**
 * Return the icon HTML for an entry type in the dashboard_d add-entry dropdown.
 * @param {object} type  Entry type object with id and name
 * @returns {string} HTML string for the icon <i> element
 */
function getEntryTypeIcon(type) {
    if (!type) return '';
    if (type.id === 'income') return '<i class="fa-solid fa-plus category-icon"></i>';
    if (type.id === 'expense') return '<i class="fa-solid fa-minus category-icon"></i>';
    if (type.id && type.id.startsWith('ca_')) return '<i class="fa-kit fa-solid-credit-card-circle-minus category-icon"></i>';
    return '';
}

/**
 * Show an inline warning right above a part of a form that still needs
 * filling in, with an orange highlight border around it - the end-date
 * options, or any field's box (an input's container, a row of controls).
 * The box must be able to hold the floating message: an element, not an
 * <input> itself.
 * @param {string|Element|jQuery} box  the area to outline
 * @param {string} message             what is missing
 */
function showFieldWarning(box, message) {
    var $box = $(box).first();
    if (!$box.length) return;

    // Remove any existing warning first
    clearTimeout($box.data('fieldWarningTimer'));
    $box.children('.end-date-inline-toast').remove();

    // Add highlight
    $box.addClass('end-date-warning-highlight');

    // Create floating toast (absolute positioned, no layout shift)
    var $toast = $('<div class="end-date-inline-toast">' +
        '<i class="fa-solid fa-triangle-exclamation"></i><span></span></div>');
    $toast.find('span').text(message);

    $box.append($toast);

    // Scroll into view
    $toast[0].scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    // Auto remove after 4 seconds, or as soon as the field is changed - an
    // outline left on a field already fixed reads as a second problem.
    function clear() {
        clearTimeout($box.data('fieldWarningTimer'));
        $box.off('.fieldWarning');
        $box.removeClass('end-date-warning-highlight');
        $toast.addClass('end-date-inline-toast-removing');
        $toast.on('animationend', function() { $toast.remove(); });
    }
    $box.off('.fieldWarning').on('input.fieldWarning change.fieldWarning', clear);
    $box.data('fieldWarningTimer', setTimeout(clear, 4000));
}

/**
 * The end-date options inside a .date-row - showFieldWarning on that row.
 * @param {string} endDateSelector  jQuery selector for the end-date <input>
 */
function showEndDateWarning(endDateSelector) {
    showFieldWarning($(endDateSelector).closest('.date-row'), 'Please select an end date option.');
}

// ═══════════════════════════════════════════════════════════════
// A NEW CATEGORY'S GROUP, AS THE AI CHOSE IT
// ═══════════════════════════════════════════════════════════════
// The routes that create a category (add_income_category,
// add_expense_category, add-recurring-*) answer with ai_group =
// {kind, category, group} when Claude filed the new category into a group
// (_ai_place_new_category in app.py). Every one of their callers is $.ajax,
// so one hook here says so on every page, with a Show that opens Manage
// Categories searched for it.
//
// Most of those callers reload the page straight after, which would take a
// toast with it. So the note is kept in sessionStorage and shown by the next
// page as it loads - or by this one, if it is still standing a moment later.
(function () {
    var KEY = '_aiGroupNotes';
    var FRESH_MS = 30000;
    function read() {
        try { return JSON.parse(sessionStorage.getItem(KEY) || '[]') || []; } catch (e) { return []; }
    }
    function write(list) {
        try {
            if (list.length) { sessionStorage.setItem(KEY, JSON.stringify(list)); }
            else { sessionStorage.removeItem(KEY); }
        } catch (e) {}
    }
    function show(note) {
        showToast('AI put "' + note.category + '" in ' + note.group + '.', 'info', 8000, {
            action: {
                label: 'Show',
                onClick: function () {
                    location.href = '/manage-categories?find=' + encodeURIComponent(note.category);
                }
            }
        });
    }
    function showPending() {
        var notes = read().filter(function (n) { return n && Date.now() - (n.at || 0) < FRESH_MS; });
        write([]);
        notes.forEach(show);
    }
    if (window.jQuery) {
        $(document).ajaxSuccess(function (event, xhr, settings, data) {
            var placed = data && typeof data === 'object' ? data.ai_group : null;
            if (!placed || !placed.group || !placed.category) { return; }
            var notes = read();
            notes.push({ category: placed.category, group: placed.group, at: Date.now() });
            write(notes);
            setTimeout(showPending, 1500);
        });
        $(showPending);
    }
})();

// ═══════════════════════════════════════════════════════════════
// GENERIC CONFIRM MODAL
// ═══════════════════════════════════════════════════════════════

/**
 * Show a confirm/cancel modal (replaces native confirm()).
 * Returns a Promise<boolean>.
 *
 * @param {Object} opts
 * @param {string} opts.message      - Body text
 * @param {string} [opts.title]      - Modal title (default: 'Confirm')
 * @param {string} [opts.confirmText]- Confirm button label (default: 'Confirm')
 * @param {string} [opts.cancelText] - Cancel button label (default: 'Cancel')
 * @param {boolean}[opts.danger]     - Use red confirm button (default: false)
 * @param {boolean}[opts.hideCancel] - Hide the cancel button (default: false)
 * @param {Object} [opts.checkbox]   - Optional "remember this" checkbox
 * @param {string}  opts.checkbox.label      - Its label
 * @param {string}  opts.checkbox.storageKey - localStorage key to remember it under
 * @param {string} [opts.checkbox.persistOn] - 'confirm' (default), 'cancel' or 'both'
 * @param {*}      [opts.checkbox.skipResult]- what to resolve with when remembered
 *                                             (default true)
 */
// The dialog's markup. ids only on the one shared element: a stacked copy
// carries the same classes and none of the ids, so nothing that looks the
// shared one up by id can land on the copy.
var _openConfirmModals = [];
function _confirmModalMarkup(withIds) {
    function id(name) { return withIds ? ' id="' + name + '"' : ''; }
    return '<div class="modal-content center-modal">' +
        '<span' + id('generic-confirm-close') + ' class="close-modal generic-confirm-close">&times;</span>' +
        '<h2' + id('generic-confirm-title') + ' class="generic-confirm-title">Confirm</h2>' +
        '<p' + id('generic-confirm-message') + ' class="generic-confirm-message"></p>' +
        // A slot for callers needing more than a sentence - the end-of-day
        // bucket prompt puts a list of entries here. Empty and hidden for
        // every caller that does not use it.
        '<div' + id('generic-confirm-body') + ' class="generic-confirm-body"></div>' +
        '<div' + id('generic-confirm-checkbox-row') + ' class="modal-checkbox-row generic-confirm-checkbox-row" style="display:none;">' +
            '<input type="checkbox"' + id('generic-confirm-checkbox') + ' class="generic-confirm-checkbox">' +
            '<label' + (withIds ? ' for="generic-confirm-checkbox"' : '') + id('generic-confirm-checkbox-label') +
                ' class="generic-confirm-checkbox-label"></label>' +
        '</div>' +
        '<div class="modal-buttons">' +
            '<button' + id('generic-confirm-btn') + ' class="generic-confirm-btn">Confirm</button>' +
            '<button' + id('generic-cancel-btn') + ' class="generic-cancel-btn">Cancel</button>' +
        '</div>' +
    '</div>';
}

function showConfirmModal(opts) {
    return new Promise(function(resolve) {
        // A remembered checkbox short-circuits the dialog. What it resolves to
        // depends on what the checkbox meant:
        //
        //   "do not ask again"       -> the user already agreed, so confirm.
        //   "do not show this again" -> the user dismissed it, so do NOT.
        //
        // skipResult says which. It defaults to true, the original behaviour,
        // which is what the entry-update callers in the dashboards expect.
        if (opts.checkbox && opts.checkbox.storageKey) {
            if (localStorage.getItem(opts.checkbox.storageKey) === '1') {
                resolve(opts.checkbox.skipResult !== undefined
                        ? opts.checkbox.skipResult : true);
                return;
            }
        }

        // One element, shared by every caller and kept between openings: the
        // bucket prompt wires handlers onto its body once and reads its close
        // function back from there.
        var base = document.getElementById('generic-confirm-modal');
        if (!base) {
            base = document.createElement('div');
            base.id = 'generic-confirm-modal';
            base.className = 'modal generic-confirm';
            base.innerHTML = _confirmModalMarkup(true);
            document.body.appendChild(base);
        }
        // A caller that may find the dialog already open - a question raised
        // by an answer inside the bucket prompt, say - asks to stack: a second
        // dialog of the same shape over the first, gone again when closed. The
        // first stays as it was, inert underneath, and its keys are ignored
        // until the one on top has gone (see onKeydown).
        var stacked = !!(opts.stack && base.classList.contains('modal--open'));
        var modal = base;
        if (stacked) {
            modal = document.createElement('div');
            modal.className = 'modal generic-confirm generic-confirm-stacked';
            modal.innerHTML = _confirmModalMarkup(false);
            document.body.appendChild(modal);
        }

        var titleEl      = modal.querySelector('.generic-confirm-title');
        var msgEl        = modal.querySelector('.generic-confirm-message');
        var confirmBtn   = modal.querySelector('.generic-confirm-btn');
        var cancelBtn    = modal.querySelector('.generic-cancel-btn');
        var closeBtn     = modal.querySelector('.generic-confirm-close');
        var checkboxRow  = modal.querySelector('.generic-confirm-checkbox-row');
        var checkboxEl   = modal.querySelector('.generic-confirm-checkbox');
        var checkboxLbl  = modal.querySelector('.generic-confirm-checkbox-label');

        titleEl.textContent   = opts.title || 'Confirm';
        msgEl.textContent     = opts.message || '';
        confirmBtn.textContent= opts.confirmText || 'Confirm';
        cancelBtn.textContent = opts.cancelText || 'Cancel';

        // Hide cancel button if requested (for OK-only informational modals)
        cancelBtn.style.display = opts.hideCancel ? 'none' : '';

        // bodyHtml puts arbitrary content in the dialog; hideConfirm drops the
        // default action button for callers whose content carries its own.
        // This is why there is one modal implementation and not two: a second
        // one diverges on focus, escape and backdrop handling immediately, and
        // the difference stays invisible until someone hits it.
        var bodyEl = modal.querySelector('.generic-confirm-body');
        if (opts.bodyHtml) {
            bodyEl.innerHTML = opts.bodyHtml;
            bodyEl.style.display = '';
        } else {
            bodyEl.innerHTML = '';
            bodyEl.style.display = 'none';
        }
        confirmBtn.style.display = opts.hideConfirm ? 'none' : '';
        // A caller may disable the confirm button while its body is not ready
        // to be confirmed - onReady hands it the button. A disabled button
        // answers neither a click nor Enter. Enabled again on every opening,
        // because the element is shared.
        confirmBtn.disabled = false;

        // A modifier class for callers that need this dialog to look or behave
        // differently - the bucket prompt blurs the page behind it. Cleared
        // every time, because the element is shared with every other caller.
        if (modal.dataset.modifier) {
            modal.classList.remove(modal.dataset.modifier);
            delete modal.dataset.modifier;
        }
        if (opts.modalClass) {
            modal.classList.add(opts.modalClass);
            modal.dataset.modifier = opts.modalClass;
        }

        // Cleared every time for the same reason the modifier is: the element
        // is shared, and a dialog that does not animate its own exit must not
        // inherit the opt-out from one that does.

        if (opts.danger) {
            confirmBtn.classList.add('danger');
        } else {
            confirmBtn.classList.remove('danger');
        }

        // Checkbox setup
        if (opts.checkbox && opts.checkbox.label) {
            checkboxRow.style.display = '';
            checkboxLbl.textContent = opts.checkbox.label;
            checkboxEl.checked = false;
        } else {
            checkboxRow.style.display = 'none';
        }

        // The last moment at which a caller can set the state the dialog is
        // FIRST PAINTED in. onReady is too late for that: by then the element
        // is displayed, and anything it does is a second frame the user can
        // see. A dialog that grows out of a corner has to start collapsed
        // here, or it shows at full size and then snaps small.
        if (typeof opts.beforeShow === 'function') {
            try { opts.beforeShow(modal, modal.querySelector('.modal-content')); }
            catch (e) { /* a bad hook must not stop the dialog opening */ }
        }

        modal.classList.add('modal--open');
        _openConfirmModals.push(modal);

        // onReady lets a caller with custom body content wire its own handlers
        // and close the dialog with whatever result it likes, while still
        // reusing this shell's escape, backdrop and cleanup behaviour.
        if (typeof opts.onReady === 'function') {
            try { opts.onReady(bodyEl, function (r) { cleanup(r); }, confirmBtn); }
            catch (e) { /* a caller's wiring must not trap the dialog open */ }
        }

        // Guards against a second close arriving mid-animation - escape while
        // the dialog is already flying to the corner, say.
        var closing = false;

        function cleanup(result) {
            if (closing) { return; }
            closing = true;

            // beforeClose lets a caller animate the dialog out before it is
            // dismantled. Returning a promise holds the teardown until it
            // settles; anything else, or a rejection, closes immediately -
            // a broken animation must never leave the dialog stuck open.
            if (typeof opts.beforeClose === 'function') {
                var pending;
                try { pending = opts.beforeClose(result); } catch (e) { pending = null; }
                if (pending && typeof pending.then === 'function') {
                    pending.then(function () { finishClose(result); },
                                 function () { finishClose(result); });
                    return;
                }
            }
            finishClose(result);
        }

        function finishClose(result) {
            modal.classList.remove('modal--open');
            confirmBtn.removeEventListener('click', onConfirm);
            cancelBtn.removeEventListener('click', onCancel);
            closeBtn.removeEventListener('click', onCancel);
            modal.removeEventListener('click', onBackdrop);
            document.removeEventListener('keydown', onKeydown);
            var at = _openConfirmModals.indexOf(modal);
            if (at !== -1) { _openConfirmModals.splice(at, 1); }
            resolve(result);
            // A stacked copy is not kept: the next one is built afresh. Taken
            // out once its closing animation has played - removed at once, it
            // vanished without one.
            if (stacked) { setTimeout(function () { modal.remove(); }, 700); }
        }
        function persistCheckbox(outcome) {
            // persistOn says which outcomes record the preference. 'confirm' is
            // the default and the original behaviour; a "do not show again"
            // checkbox needs 'both', because the point is that it was ticked
            // while dismissing.
            if (!opts.checkbox || !opts.checkbox.storageKey || !checkboxEl.checked) {
                return;
            }
            var when = opts.checkbox.persistOn || 'confirm';
            if (when === 'both' || when === outcome) {
                localStorage.setItem(opts.checkbox.storageKey, '1');
            }
        }
        function onConfirm() {
            if (confirmBtn.disabled) { return; }
            persistCheckbox('confirm');
            cleanup(true);
        }
        function onCancel()  {
            persistCheckbox('cancel');
            cleanup(false);
        }
        function onBackdrop(e) { if (e.target === modal) cleanup(false); }
        function onKeydown(e) {
            // Only the dialog on top answers to the keyboard.
            if (_openConfirmModals[_openConfirmModals.length - 1] !== modal) { return; }
            if (e.key === 'Enter') { e.preventDefault(); onConfirm(); }
            else if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
        }

        confirmBtn.addEventListener('click', onConfirm);
        cancelBtn.addEventListener('click', onCancel);
        closeBtn.addEventListener('click', onCancel);
        modal.addEventListener('click', onBackdrop);
        document.addEventListener('keydown', onKeydown);
    });
}

// ===== Bank Reconnection Alert =====
// Check for bank connections needing reconnection on page load
(function() {
    // Only run on pages that have the reconnect modal
    if (!document.getElementById('bank-reconnect-modal')) return;
    
    // Check localStorage to see if user already saw this today
    const dismissedKey = 'bank_reconnect_dismissed_date';
    const dismissedDate = localStorage.getItem(dismissedKey);
    const today = new Date().toDateString();
    if (dismissedDate === today) {
        return; // Already shown today
    }
    
    // Check for connections needing reconnection
    fetch('/api/bank/check-reconnect')
        .then(response => response.json())
        .then(data => {
            if (data.needs_reconnect && data.connections && data.connections.length > 0) {
                showReconnectModal(data.connections);
                // Mark as shown for today
                localStorage.setItem(dismissedKey, today);
            }
        })
        .catch(err => console.error('Error checking reconnect status:', err));
})();

// Store reconnect data globally for the modal
window._bankReconnectData = null;

function showReconnectModal(connections) {
    window._bankReconnectData = connections;
    
    const modal = document.getElementById('bank-reconnect-modal');
    const detailsDiv = document.getElementById('reconnect-modal-details');
    const messageEl = document.getElementById('reconnect-modal-message');
    
    if (!modal || !detailsDiv) return;
    
    // Build details HTML
    let detailsHtml = '';
    connections.forEach(conn => {
        detailsHtml += `
            <div class="bank-name"><i class="fa-solid fa-building-columns"></i> ${escapeHtml(conn.institution_name)}</div>
            <div class="bank-status">Disconnected</div>
        `;
    });
    detailsDiv.innerHTML = detailsHtml;
    
    // Update message if multiple
    if (connections.length > 1) {
        messageEl.textContent = `${connections.length} bank connections need to be reconnected to continue syncing transactions.`;
    } else {
        messageEl.textContent = 'One of your bank connections needs to be reconnected to continue syncing transactions.';
    }
    
    // Show modal
    modal.classList.add('modal--open');
}

function dismissReconnectModal() {
    const modal = document.getElementById('bank-reconnect-modal');
    if (modal) {
        modal.classList.remove('modal--open');
    }
    // Already marked as shown for today when modal appeared
}

function goToReconnect() {
    if (window._bankReconnectData && window._bankReconnectData.length > 0) {
        // Go to profile page with reconnect parameter for first connection
        const connectionId = window._bankReconnectData[0].connection_id;
        window.location.href = '/settings?reconnect=' + encodeURIComponent(connectionId) + '#bank';
    } else {
        window.location.href = '/profile';
    }
}

// ===== End Bank Reconnection Alert =====

// Calendarnav shadow on scroll
(function() {
    const calendarnav = document.querySelector('.calendarnav');
    if (calendarnav) {
        function updateCalendarnavShadow() {
            if (window.scrollY > 0) {
                calendarnav.classList.add('scrolled');
            } else {
                calendarnav.classList.remove('scrolled');
            }
        }
        window.addEventListener('scroll', updateCalendarnavShadow);
        // Run once immediately in case page is already scrolled
        updateCalendarnavShadow();
    }
})();

// Format a number with commas and 2 decimal places (e.g., 1234567.89 -> "1,234,567.89")
function formatNumberWithCommas(value) {
    const num = parseFloat(value) || 0;
    return num.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

// Function to refresh the notification badge in the nav
function refreshNotificationBadge() {
    $.ajax({
        url: '/get-unread-notification-count',
        method: 'GET',
        success: function(response) {
            const badge = $('.notification-badge');
            const count = response.count || 0;
            
            if (count === 0) {
                // Remove the badge if no unread notifications
                badge.remove();
            } else if (badge.length === 0) {
                // Add badge if it doesn't exist and there are unread notifications
                $('.nav-notifications').append('<span class="notification-badge"></span>');
            }
        },
        error: function() {
            console.error('Failed to refresh notification badge');
        }
    });
}

// Function to toggle the display of the side navigation
function toggleSidenav() {
    const sidenav = document.getElementById('sidenav');
    const button = document.querySelector('.hamburger-button');
    if (sidenav.classList.contains('open')) {
        sidenav.classList.remove('open');
        button.style.left = '10px';
    } else {
        sidenav.classList.add('open');
        button.style.left = '218px'; // Adjusted for the open state
    }
}

// Function to delete a user account
async function deleteUser(url) {
    var confirmed = await showConfirmModal({
        title: 'Delete Account',
        message: 'Are you sure you want to delete your account? This action cannot be undone.',
        confirmText: 'Delete',
        cancelText: 'Cancel',
        danger: true
    });
    if (confirmed) {
        const form = document.createElement('form');
        form.method = 'POST';
        form.action = url;
        document.body.appendChild(form);
        form.submit(); // Submit the form to delete the account
    }
}

// Function to toggle the upload prompt for profile picture
function toggleUploadPrompt() {
    const uploadPrompt = document.getElementById("uploadPrompt");
    if (uploadPrompt.style.display === "block") {
        uploadPrompt.style.display = "none";
    } else {
        uploadPrompt.style.display = "block";

        // Close the upload prompt when clicking outside of it
        document.addEventListener('click', closeUploadPromptOnClickOutside);
    }
}

function closeUploadPromptOnClickOutside(event) {
    const uploadPrompt = document.getElementById("uploadPrompt");
    const picEditButton = document.querySelector('.pic-edit-button');

    // Check if the upload prompt is open and the clicked element is outside of the prompt and the button
    if (uploadPrompt.style.display === "block" && !uploadPrompt.contains(event.target) && !picEditButton.contains(event.target)) {
        uploadPrompt.style.display = "none";

        // Remove the event listener after closing the prompt
        document.removeEventListener('click', closeUploadPromptOnClickOutside);
    }
}

// Register Page

document.addEventListener("DOMContentLoaded", function() {
    if (document.body.id === "register-body") {
        const usernameInput = document.getElementById("username");
        const submitButton = document.getElementById("submit-button");
        const submitIcon = document.getElementById("submit-icon");

        // Event listener for when the user leaves the username field
        usernameInput.addEventListener("blur", function() {
            const username = usernameInput.value;
            const emailPattern = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

            if (!emailPattern.test(username)) {
                submitIcon.classList.remove("fa-check");
                submitIcon.classList.add("fa-times");
                submitButton.disabled = true; // Disable the submit button
            } else {
                // Simulate an AJAX request to check if the username is taken
                $.ajax({
                    url: "{{ url_for('check_username') }}",
                    method: "POST",
                    data: { username: username },
                    success: function(response) {
                        if (response.status == 'taken') {
                            submitIcon.classList.remove("fa-check");
                            submitIcon.classList.add("fa-times");
                            submitButton.disabled = true; // Disable the submit button
                        } else {
                            submitIcon.classList.remove("fa-times");
                            submitIcon.classList.add("fa-check");
                            submitButton.disabled = false; // Enable the submit button
                        }
                    }
                });
            }
        });
    }
});

// Login Page

document.addEventListener("DOMContentLoaded", function() {
    if (document.body.id === "login-body") {
        const loginModal = document.getElementById("loginModal");
        const loginMessage = document.getElementById("loginMessage");

        // Function to open the modal with a specific message
        function openModal(message) {
            loginMessage.textContent = message;
            loginModal.style.display = "flex";
            setTimeout(function() {
                loginModal.style.display = "none";
            }, 3000); // Auto-close modal after 3 seconds
        }

        // Check if there are any messages passed via Flask
        const urlParams = new URLSearchParams(window.location.search);
        const message = urlParams.get('message');

        if (message) {
            openModal(message);
        }
    }
});

// Profile Page

document.addEventListener("DOMContentLoaded", function() {
    if (document.body.id === "profile-body") {
        const successModal = document.getElementById("successModal");
        const successMessage = document.getElementById("successMessage");

        // Only proceed if the modal elements are found
        if (successModal && successMessage) {
            // Function to open the modal with a specific message and auto-close it after 3 seconds
            function openModal(message) {
                successMessage.textContent = message;
                successModal.style.display = "flex";
                setTimeout(function() {
                    successModal.style.display = "none";
                    // Clear the URL parameters after the modal is closed
                    window.history.replaceState({}, document.title, window.location.pathname);
                }, 3000); // Auto-close modal after 3 seconds
            }

            // Close the modal when the user clicks anywhere outside of the modal
            window.addEventListener("click", function(event) {
                if (event.target == successModal) {
                    successModal.style.display = "none";
                    // Clear the URL parameters after the modal is closed
                    window.history.replaceState({}, document.title, window.location.pathname);
                }
            });

            // Trigger the modal after a successful update
            if (window.location.search.includes("success=password")) {
                openModal("Your password has been updated successfully!");
            }
        }
    }
});

let dashboardSpinnerCount = 0;

// Use localStorage to remember if the spinner has ever been shown
function hasSpinnerEverShown() {
    return localStorage.getItem('dashboardSpinnerEverShown') === 'true';
}

function setSpinnerEverShown() {
    localStorage.setItem('dashboardSpinnerEverShown', 'true');
}

function showDashboardSpinner(show = true, context = "") {
    const container = document.getElementById('dashboard-loading-spinner-container');
    if (show) {
        dashboardSpinnerCount++;
        container.style.display = 'block';

        // Only on the first ever show (per browser), center spinner and then move to bottom right, never again
        if (!hasSpinnerEverShown()) {
            container.classList.remove('spinner-bottom-right');
            container.classList.add('spinner-center');
            setTimeout(() => {
                container.classList.remove('spinner-center');
                container.classList.add('spinner-bottom-right');
                setSpinnerEverShown();
            }, 1000); // 1 second delay before moving
        } else {
            container.classList.add('spinner-bottom-right');
            container.classList.remove('spinner-center');
        }
    } else {
        dashboardSpinnerCount = Math.max(0, dashboardSpinnerCount - 1);
        if (dashboardSpinnerCount === 0) {
            container.style.display = 'none';
        }
    }
}

// ===================== Text Fit Helpers (global) =====================
var _fitMinFontSize = 8;

// Get the CSS base font size from the table itself (never has inline overrides)
function _fitGetBaseFontSize(el) {
    var table = el.closest('#income-table, #expenses-table, .cas-table, #income-categories-table, #expense-categories-table, .ca-categories-table, #remainder-row-right, #savings-row-right');
    if (table) return parseFloat(window.getComputedStyle(table).fontSize);
    var wrapper = el.closest('#dashboard-wrapper');
    if (wrapper) return parseFloat(window.getComputedStyle(wrapper).fontSize);
    return parseFloat(window.getComputedStyle(el).fontSize);
}

// Measure text width at a given font size
function _fitTextWidth(text, fontSize, fontWeight, fontFamily) {
    var span = document.createElement('span');
    span.style.cssText = 'visibility:hidden;position:absolute;white-space:nowrap;font-size:' + fontSize + 'px;font-weight:' + fontWeight + ';font-family:' + fontFamily;
    span.textContent = text;
    document.body.appendChild(span);
    var w = span.offsetWidth;
    document.body.removeChild(span);
    return w;
}

// Fit a single element: shrink if needed, restore if possible
function fitElement(el, text, availableWidth) {
    if (!text.trim() || availableWidth <= 0) { el.style.fontSize = ''; return; }
    var baseFontSize = _fitGetBaseFontSize(el);
    var style = window.getComputedStyle(el);
    var fw = style.fontWeight, ff = style.fontFamily;

    if (_fitTextWidth(text, baseFontSize, fw, ff) <= availableWidth) {
        el.style.fontSize = '';
        return;
    }
    var fs = baseFontSize;
    while (fs > _fitMinFontSize && _fitTextWidth(text, fs, fw, ff) > availableWidth) {
        fs -= 0.5;
    }
    el.style.fontSize = fs + 'px';
}

// Function to scale font size to fit text within container width
// Fit text to container — shrinks font only when text overflows, restores when space is available
function fitTextToContainer() {
    // Bottom rows / special rows (direct text in td)
    document.querySelectorAll('#income-bottom-row td, #last-remainder-row-right td, #expenses-bottom-row td, .ca-bottom-row td, #remainder-row-right td, #savings-row-right td').forEach(function(td) {
        var s = window.getComputedStyle(td);
        var avail = td.offsetWidth - (parseFloat(s.paddingLeft) || 0) - (parseFloat(s.paddingRight) || 0);
        fitElement(td, td.textContent, avail);
    });

    // Input cells in weekly dashboard tables
    document.querySelectorAll('#income-table td:not(.category-cell) input, #expenses-table td:not(.category-cell) input, .cas-table td:not(.category-cell) input').forEach(function(input) {
        var s = window.getComputedStyle(input);
        var avail = input.offsetWidth - (parseFloat(s.paddingLeft) || 0) - (parseFloat(s.paddingRight) || 0);
        fitElement(input, input.value, avail);
    });

    // Dashboard-d amount cells
    document.querySelectorAll('.dashboard-d-amount-cell').forEach(function(cell) {
        var input = cell.querySelector('input');
        var target = input || cell;
        var text = input ? input.value : cell.textContent;
        var s = window.getComputedStyle(target);
        var avail = target.offsetWidth - (parseFloat(s.paddingLeft) || 0) - (parseFloat(s.paddingRight) || 0);
        fitElement(target, text, avail);
    });

    // Group header sum cells
    document.querySelectorAll('.group-sum-cell').forEach(function(td) {
        var s = window.getComputedStyle(td);
        var avail = td.offsetWidth - (parseFloat(s.paddingLeft) || 0) - (parseFloat(s.paddingRight) || 0);
        fitElement(td, td.textContent, avail);
    });

    // Category name spans in sidebar cells
    document.querySelectorAll('.category-cell .category-name').forEach(function(span) {
        var td = span.closest('.category-cell');
        if (!td) return;
        var s = window.getComputedStyle(td);
        var avail = td.offsetWidth - (parseFloat(s.paddingLeft) || 0) - (parseFloat(s.paddingRight) || 0);
        // Account for icon width
        var icon = span.querySelector('.category-icon');
        if (icon) avail -= icon.offsetWidth + 4;
        // Account for sort handle / lock when in edit mode
        var sortHandle = td.querySelector('.sort-handle, .sort-handle-lock');
        if (sortHandle && sortHandle.offsetWidth > 0) avail -= sortHandle.offsetWidth + 4;
        // Account for edit button when visible
        var editBtn = td.querySelector('.rename-category-btn, .delete-category-btn');
        if (editBtn && editBtn.offsetWidth > 0) avail -= editBtn.offsetWidth + 4;
        // Get just the text node content (excluding icon text)
        var text = '';
        span.childNodes.forEach(function(n) { if (n.nodeType === 3) text += n.textContent; });
        text = text.trim();
        if (text) fitElement(span, text, avail);
    });

    // Group name spans in sidebar group headers
    document.querySelectorAll('.category-cell .group-toggle').forEach(function(span) {
        var td = span.closest('.category-cell');
        if (!td) return;
        var s = window.getComputedStyle(td);
        var avail = td.offsetWidth - (parseFloat(s.paddingLeft) || 0) - (parseFloat(s.paddingRight) || 0);
        // Account for chevron icon
        var chevron = span.querySelector('.group-chevron');
        if (chevron) avail -= chevron.offsetWidth + 6;
        // Account for sort handle when in edit mode
        var sortHandle = td.querySelector('.group-sort-handle, .group-sort-handle-lock');
        if (sortHandle && sortHandle.offsetWidth > 0) avail -= sortHandle.offsetWidth + 4;
        // Get just the text node content
        var text = '';
        span.childNodes.forEach(function(n) { if (n.nodeType === 3) text += n.textContent; });
        text = text.trim();
        if (text) fitElement(span, text, avail);
    });
}

// Debounced fitText handler
let fitTextTimeout;
function fitTextDebounced() {
    clearTimeout(fitTextTimeout);
    fitTextTimeout = setTimeout(fitTextWhenStill, 150);
}

// Never while a page is turning. Fitting measures every cell and forces
// layout - tens of milliseconds with a little data, far more with a lot -
// and a frame that long in the middle of the slide made Chrome show the
// slide a frame back from where it had got to: the page jumping back and
// in again as it landed (2026-11-09). pageTurn fits the page itself before
// it slides; anything the tables change during the slide waits until it
// has finished.
function fitTextWhenStill() {
    if (typeof pageTurnBusy === 'function' && pageTurnBusy()) {
        fitTextTimeout = setTimeout(fitTextWhenStill, 80);
        return;
    }
    fitTextToContainer();
}

// Run fitText on load and resize
document.addEventListener('DOMContentLoaded', function() {
    setTimeout(fitTextToContainer, 100);
    
    // Watch for DOM changes in tables and re-fit text
    const observer = new MutationObserver(fitTextDebounced);
    
    // Weekly dashboard tables
    const tables = document.querySelectorAll('#income-table, #expenses-table, .cas-table');
    tables.forEach(function(table) {
        observer.observe(table, { childList: true, subtree: true, characterData: true });
    });

    // Sidebar category tables
    const sidebarTables = document.querySelectorAll('#income-categories-table, #expense-categories-table, .ca-categories-table');
    sidebarTables.forEach(function(table) {
        observer.observe(table, { childList: true, subtree: true, characterData: true });
    });
    
    // Day dashboard wrapper
    const dashboardWrapper = document.getElementById('dashboard-wrapper');
    if (dashboardWrapper) {
        observer.observe(dashboardWrapper, { childList: true, subtree: true, characterData: true });
    }
});
window.addEventListener('resize', fitTextDebounced);

/* Modal scroll indicator — pulsing arrow when submit button is out of view */
document.addEventListener('DOMContentLoaded', function() {
    var formSelectors = '.income-form-container, .expense-form-container, .ca-form-container, .convert-recurring-form-container';

    document.querySelectorAll(formSelectors).forEach(function(container) {
        var submitBtn = container.querySelector('button[type="submit"]');
        if (!submitBtn) return;

        var indicator = document.createElement('div');
        indicator.className = 'modal-scroll-indicator hidden';
        indicator.innerHTML = '<i class="fa-solid fa-chevron-down"></i>';
        submitBtn.parentNode.insertBefore(indicator, submitBtn);

        function checkSubmitVisible() {
            var cRect = container.getBoundingClientRect();
            // Skip if container has no size (not rendered yet)
            if (cRect.height === 0) return;
            var bRect = submitBtn.getBoundingClientRect();
            // Submit is visible when its top edge is within the container's visible area
            if (bRect.top < cRect.bottom - 10) {
                indicator.classList.add('hidden');
            } else {
                indicator.classList.remove('hidden');
            }
        }

        container.addEventListener('scroll', checkSubmitVisible, { passive: true });
        // Also listen on the modal itself in case it's the scroll container
        var modal = container.closest('.modal');
        if (modal) {
            modal.addEventListener('scroll', checkSubmitVisible, { passive: true });
        }

        // Detect when the parent .modal is shown
        if (modal) {
            var obs = new MutationObserver(function() {
                if (modal.style.display === 'flex' || modal.style.display === 'block') {
                    // Poll until container has layout, then check
                    var attempts = 0;
                    var poll = setInterval(function() {
                        attempts++;
                        checkSubmitVisible();
                        if (container.getBoundingClientRect().height > 0 || attempts > 10) {
                            clearInterval(poll);
                        }
                    }, 50);
                }
            });
            obs.observe(modal, { attributes: true, attributeFilter: ['style'] });
        }

        // Also check on window resize (keyboard open/close on mobile)
        window.addEventListener('resize', checkSubmitVisible);

        // Watch for DOM changes inside the form (e.g. cadence change showing/hiding fields)
        var contentObs = new MutationObserver(function() {
            // Small delay to let layout settle after DOM change
            setTimeout(checkSubmitVisible, 30);
        });
        contentObs.observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });

        // Also listen for input/select changes that may toggle field visibility
        container.addEventListener('change', function() { setTimeout(checkSubmitVisible, 30); });
    });
});

// ═══════════════════════════════════════════════════════════════
// A NOTIFICATION AS IT ARRIVES
// ═══════════════════════════════════════════════════════════════
// A notification that comes in while someone is looking at the app opens the
// bell's dropdown, with the new one on top - on every device that has the app
// open, not only the one whose action raised it. Only one that arrived while
// the app was open: what was already there when the person signed in never
// opens it. Only for someone looking: not while the tab is hidden or the
// window is behind another, and held until they come back to it (focus asks
// again). Not over a dialog either - it waits for that one to close.
//
// The baseline is the tab's, not the page's. Each tab remembers the newest
// notification it has accounted for (sessionStorage, which a reload keeps),
// starting from the newest there was when it was first drawn (nav.html,
// data-notification-after). It has to outlive the page: on another device
// the change that carries a notification also marks the page for a reload,
// and the first touch there - often before the window even has focus -
// reloads it. A baseline taken afresh from that new page already counted the
// notification, and it never opened anywhere but the device that raised it.
// A page without the nav bar - signed out, the login and MFA pages - clears
// it, so signing in starts from what is there at that moment.
//
// The projected shortfall is one standing notification restated in place
// (app.py, _set_shortfall_notification), so its id never grows. It is
// followed by its own key instead - its id and the moment it was last
// restated (nav.html data-shortfall, and shortfall_key from the endpoint) -
// kept per tab the same way: whenever it goes below zero or changes, the list
// opens; when it goes away, nothing does.
//
// The poller below is what notices: whatever writes a notification moves the
// data version, and the poller asks here before it marks the page for a
// reload - and the reload waits while the check is in flight or the dropdown
// it opened is still open, so moving the mouse to it does not reload the page
// out from under it.
window.blankeeNotificationArrivals = (function () {
    var KEY = 'blankee.notifications.after';
    var SHORTFALL_KEY = 'blankee.notifications.shortfall';
    var after = null;    // the newest notification id this tab has accounted for
    var shortfall = null; // the standing shortfall's key as this tab last showed it
    var busy = false;    // a check in flight, or the dropdown it opened still open
    var again = false;   // asked to check while busy

    function remember() {
        try {
            sessionStorage.setItem(KEY, String(after));
            sessionStorage.setItem(SHORTFALL_KEY, shortfall || '');
        } catch (e) {}
    }

    function baseline() {
        if (after !== null) { return true; }
        var bar = document.querySelector('.nav-bar[data-notification-after]');
        var v = bar ? bar.getAttribute('data-notification-after') : null;
        if (v === null || v === '') { return false; }
        var newest = Number(v) || 0;
        var kept = null;
        try { kept = sessionStorage.getItem(KEY); } catch (e) {}
        // The tab's own baseline when it has one. One past the newest there
        // is cannot be this account's - another person's, in the same tab
        // without a sign-in page between - so the page's own is taken then.
        after = (kept !== null && kept !== '' && Number(kept) <= newest) ? Number(kept) : newest;
        var keptShortfall = null;
        try { keptShortfall = sessionStorage.getItem(SHORTFALL_KEY); } catch (e) {}
        shortfall = (kept !== null && keptShortfall !== null) ? keptShortfall
                  : (bar.getAttribute('data-shortfall') || '');
        remember();
        return true;
    }

    function looking() {
        return !document.hidden && (typeof document.hasFocus !== 'function' || document.hasFocus());
    }

    function dialogOpen() {
        if (typeof _openConfirmModals !== 'undefined' && _openConfirmModals.length) { return true; }
        var open = false;
        document.querySelectorAll('.modal').forEach(function (m) {
            if (!open && m.offsetParent !== null && getComputedStyle(m).display !== 'none') { open = true; }
        });
        return open;
    }

    function openDropdown() {
        var dd = window.blankeeNotificationsDropdown;
        if (!dd) { return Promise.resolve(); }
        var bell = document.getElementById('navNotifications');
        if (bell && !bell.querySelector('.notification-badge')) {
            var badge = document.createElement('span');
            badge.className = 'notification-badge';
            bell.appendChild(badge);
        }
        dd.open();
        // Held until it is closed - by a click elsewhere, as ever.
        return new Promise(function (resolve) {
            (function watch() {
                if (!dd.isOpen()) { resolve(); return; }
                setTimeout(watch, 500);
            })();
        });
    }

    function check() {
        if (!baseline()) { return; }
        if (busy) { again = true; return; }
        if (!looking()) { return; }   // focus asks again
        busy = true;
        again = false;
        fetch('/api/notifications/recent', { headers: { 'Accept': 'application/json' }, cache: 'no-store' })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (d) {
                if (!d || !d.success) { return null; }
                var fresh = (d.items || [])
                    .filter(function (n) { return !n.is_read && Number(n.id) > after; });
                // The shortfall: news when it appears or is restated, not
                // when it goes away.
                var now = d.shortfall_key || '';
                var shortfallNews = !!now && now !== shortfall;
                shortfall = now;
                // Accounted for now, whatever happens next: never opened for twice.
                fresh.forEach(function (n) { after = Math.max(after, Number(n.id)); });
                remember();
                if (!fresh.length && !shortfallNews) { return null; }
                return new Promise(function (resolve) {
                    // Not over a dialog, and not to someone who has looked
                    // away in the meantime.
                    (function wait() {
                        if (!dialogOpen() && looking()) { resolve(openDropdown()); return; }
                        setTimeout(wait, 1500);
                    })();
                });
            })
            .catch(function () { /* the next change will ask again */ })
            .then(function () {
                busy = false;
                if (again) { check(); }
            });
    }

    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { check(); } });

    // On load: a page without the nav bar starts the next sign-in afresh; a
    // page behind its tab's baseline - reloaded for the change that carried
    // a notification - asks at once.
    function begin() {
        if (!document.querySelector('.nav-bar[data-notification-after]')) {
            try {
                sessionStorage.removeItem(KEY);
                sessionStorage.removeItem(SHORTFALL_KEY);
            } catch (e) {}
            return;
        }
        var bar = document.querySelector('.nav-bar');
        var newest = Number(bar.getAttribute('data-notification-after')) || 0;
        var standing = bar.getAttribute('data-shortfall') || '';
        if (baseline() && (after < newest || (standing && standing !== shortfall))) { check(); }
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', begin);
    } else {
        begin();
    }

    return {
        check: check,
        // The poller holds its reload while this is true.
        holding: function () { return busy; }
    };
})();

// ═══════════════════════════════════════════════════════════════
// EVERY OPEN PAGE FOLLOWS THE DATA
// ═══════════════════════════════════════════════════════════════
// The server keeps one number per person: the moment their data last
// changed (data_version, bumped by middleware.py after every real write and
// by the recalculations that run outside a request). Each page carries the
// number it was drawn with and asks every five seconds, while the tab is
// visible, whether it has moved - and at once when the window gets focus,
// since switching windows on one machine fires no visibility event.
//
// When it has, nothing happens yet. A page is never reloaded on its own:
// it reloads on the very next interaction - a click, a scroll, a key, a
// touch, the mouse moving across it. The mouse move is the usual trigger
// on a desktop, so the reload lands before a click does rather than
// swallowing it. The one exception is a field with the cursor in it: a
// reload there throws away what was typed, so a toast offers Refresh
// instead.
//
// A page's own writes carry the new number back in X-Data-Version, and the
// page adopts it, so it never mistakes its own change for someone else's.
// Comparison is numeric and one-way: versions are timestamps, a poll that
// arrives late carries an older one, and '0' (nothing recorded) is inert.
(function() {
    var INTERVAL = 5000;
    var known = null;
    var timer = null;
    var stale = false;    // a newer version was seen; reload on the next touch
    var pending = null;   // {toast} while a Refresh toast is up

    // The scroll position, wherever the page keeps it. style.css gives html
    // and body `height: 100%; overflow-y: auto`, so on most pages it is the
    // body that scrolls and window.scrollY stays 0; a page without that
    // shape scrolls the window. Read all three, write all three - the ones
    // that do not scroll ignore the write.
    function scrollPos() {
        return Math.max(window.scrollY || 0,
                        document.documentElement.scrollTop || 0,
                        document.body ? (document.body.scrollTop || 0) : 0);
    }
    function scrollTo(y) {
        window.scrollTo(0, y);
        document.documentElement.scrollTop = y;
        if (document.body) { document.body.scrollTop = y; }
    }

    // Restore the position a reload saved. The dashboards draw their content
    // after load and some of them then scroll on their own (the daily view
    // centres today), so one write at load lands before there is anything to
    // scroll to. Keep putting it back until it has held still on a settled
    // page, for a few seconds at most.
    var savedScroll = sessionStorage.getItem('_scrollY');
    if (savedScroll !== null) {
        sessionStorage.removeItem('_scrollY');
        var target = parseInt(savedScroll, 10) || 0;
        var held = 0, ticks = 0, lastHeight = -1;
        var restore = setInterval(function() {
            ticks++;
            var height = Math.max(document.documentElement.scrollHeight,
                                  document.body ? document.body.scrollHeight : 0);
            if (scrollPos() !== target) { scrollTo(target); held = 0; }
            else if (height === lastHeight) { held++; }
            lastHeight = height;
            if (held >= 5 || ticks >= 40) { clearInterval(restore); }
        }, 100);
    }

    function newer(v) { return Number(v) > Number(known || 0); }

    function arrivals() {
        if (window.blankeeNotificationArrivals) { window.blankeeNotificationArrivals.check(); }
    }

    function adopt(v) {
        if (v == null || !newer(v)) { return; }
        // The page's own write can raise a notification too.
        arrivals();
        // And can change what waits to be confirmed: the kept list goes.
        if (typeof forgetBucketPending === 'function') { forgetBucketPending(); }
        known = String(v);
        // This page has caught up on its own - its write finished after the
        // poll saw the change - so there is nothing to reload for.
        stale = false;
        if (pending) {
            _removeToast(pending.toast);
            pending = null;
        }
    }

    function reload() {
        try {
            sessionStorage.setItem('_scrollY', String(scrollPos()));
            // Ours to restore, not the browser's: its own restore would
            // fight the one above on pages that scroll the body.
            if ('scrollRestoration' in history) { history.scrollRestoration = 'manual'; }
        } catch (e) {}
        location.reload();
    }

    // A field with the cursor in it: a reload would lose what was typed.
    function typing() {
        var el = document.activeElement;
        if (!el) { return false; }
        var tag = (el.tagName || '').toLowerCase();
        if (tag === 'textarea' || tag === 'select') { return true; }
        if (tag === 'input') {
            var type = (el.getAttribute('type') || 'text').toLowerCase();
            return ['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'file', 'hidden'].indexOf(type) === -1;
        }
        return !!el.isContentEditable;
    }

    function offerRefresh() {
        if (pending) { return; }
        showToast('Data changed in another session.', 'info', 0, {
            action: { label: 'Refresh', onClick: reload },
            onDismiss: function() { pending = null; stale = false; }
        });
        var toasts = document.querySelectorAll('#toast-container .toast');
        pending = { toast: toasts[toasts.length - 1] };
    }

    // The next interaction after a change: reload, or offer it if they are
    // in the middle of typing something.
    function touched() {
        if (!stale || window._disableDataVersionReload) { return; }
        // Not while a new notification is being fetched or its dropdown is
        // open - moving the mouse to it would reload the page under it.
        if (window.blankeeNotificationArrivals && window.blankeeNotificationArrivals.holding()) { return; }
        if (typing()) { offerRefresh(); } else { reload(); }
    }
    ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(function(name) {
        document.addEventListener(name, touched, { capture: true, passive: true });
    });

    function changed(v) {
        // Asked first, so a notification behind the change is shown before
        // the page is marked for a reload.
        arrivals();
        if (window._disableDataVersionReload) { known = String(v); return; }
        // A page that is only waiting for work done elsewhere - Suggested
        // recurring while the bank's history is read - sets
        // window._reloadOnDataChange and reloads as soon as it lands; it has
        // nothing on it to lose.
        if (window._reloadOnDataChange && !typing()) { reload(); return; }
        // Noted, and that is all - see the note at the top. The version
        // itself is not adopted: a reload is what catches the page up.
        stale = true;
    }

    function stop() {
        if (timer) { clearInterval(timer); timer = null; }
    }

    function poll() {
        if (known === null) { return; }
        fetch('/api/data-version', { credentials: 'same-origin', cache: 'no-store' })
            .then(function(r) {
                // Signed out: login_required answers with a redirect to a page,
                // never a 401. Nothing to follow any more.
                if (r.redirected || !r.ok ||
                    (r.headers.get('content-type') || '').indexOf('application/json') === -1) {
                    stop();
                    return null;
                }
                return r.json();
            })
            .then(function(data) {
                if (!data || data.version == null) { return; }
                if (newer(data.version)) { changed(data.version); }
            })
            .catch(function() { /* a network blip; the next poll will tell */ });
    }

    function start() {
        stop();
        if (known === null || document.hidden) { return; }
        timer = setInterval(poll, INTERVAL);
    }

    // The page's own writes: any non-GET fetch or jQuery call whose response
    // carries X-Data-Version is this page catching up with itself.
    var origFetch = window.fetch;
    if (typeof origFetch === 'function') {
        window.fetch = function(input, init) {
            var p = origFetch.apply(this, arguments);
            var method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
            if (method === 'GET' || method === 'HEAD') { return p; }
            return p.then(function(res) {
                try { adopt(res.headers.get('X-Data-Version')); } catch (e) {}
                return res;
            });
        };
    }
    if (typeof $ !== 'undefined' && $(document).ajaxComplete) {
        $(document).ajaxComplete(function(event, xhr, settings) {
            if (settings && settings.type && settings.type.toUpperCase() !== 'GET') {
                try { adopt(xhr.getResponseHeader('X-Data-Version')); } catch (e) {}
            }
        });
    }

    document.addEventListener('visibilitychange', function() {
        if (document.hidden) { stop(); }
        else { poll(); start(); }
    });
    window.addEventListener('focus', function() {
        if (!document.hidden) { poll(); }
    });

    function begin() {
        // The baseline is the version this page was drawn with (nav.html).
        // A page without it - signed out, no nav - simply never reloads.
        var bar = document.querySelector('.nav-bar[data-version]');
        var v = bar ? bar.getAttribute('data-version') : null;
        if (v === null || v === '') { return; }
        known = String(v);
        start();
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', begin);
    } else {
        begin();
    }
})();

// ===== Recurring Mismatch Detection =====

/**
 * Fetch and display mismatch badges on a recurring page.
 * Call this from the recurring page's DOMContentLoaded handler.
 * @param {string} recurringTable - 'recurring_income', 'recurring_expense', or 'recurring_c_expense'
 */
function initRecurringMismatchBadges(recurringTable) {
    fetch('/api/recurring-mismatches?recurring_table=' + encodeURIComponent(recurringTable))
        .then(function(r) { return r.json(); })
        .then(function(data) {
            if (data.status !== 'success' || !data.mismatches || !data.mismatches.length) return;
            data.mismatches.forEach(function(m) {
                var row = document.querySelector('tr[data-recurring-id="' + m.recurring_id + '"]');
                if (!row) return;
                var nameCell = row.querySelector('td[data-column="category_name"]');
                if (!nameCell) return;
                // Don't add duplicate badge
                if (nameCell.querySelector('.recurring-mismatch-badge')) return;
                // Wrap the text node in an anchor span so badge centers on the word
                var anchor = nameCell.querySelector('.mismatch-badge-anchor');
                if (!anchor) {
                    anchor = document.createElement('span');
                    anchor.className = 'mismatch-badge-anchor';
                    // Move the first text node into the anchor
                    var textNode = null;
                    for (var i = 0; i < nameCell.childNodes.length; i++) {
                        if (nameCell.childNodes[i].nodeType === 3 && nameCell.childNodes[i].textContent.trim()) {
                            textNode = nameCell.childNodes[i];
                            break;
                        }
                    }
                    if (textNode) {
                        nameCell.insertBefore(anchor, textNode);
                        anchor.appendChild(textNode);
                    } else {
                        nameCell.insertBefore(anchor, nameCell.firstChild);
                    }
                }
                var badge = document.createElement('span');
                badge.className = 'recurring-mismatch-badge';
                var inner = document.createElement('span');
                inner.className = 'recurring-mismatch-badge-inner';
                inner.innerHTML = '<i class="fa-solid fa-exclamation"></i>';
                badge.appendChild(inner);
                badge.setAttribute('data-mismatch-id', m.id);
                badge.setAttribute('title', 'Has it changed?');
                anchor.appendChild(badge);
                badge.addEventListener('click', function(e) {
                    e.stopPropagation();
                    queueDriftPrompt(m);
                });
            });
        })
        .catch(function(err) { console.error('Mismatch fetch error:', err); });
}

/**
 * A bill or wage has come through the same new way twice - should the plan
 * follow it? Put through the shared dialog: Yes schedules the change from the
 * next due date, No puts this habit away so it is not asked about again.
 *
 * `d` is what /api/recurring-mismatches describes, or what a confirmation
 * hands back as `drift`. Resolves to whether the change was made.
 */
function driftComparison(d) {
    // Two columns: what the plan says, and what has come through twice. Only
    // the rows that differ - a habit is usually one thing, sometimes both.
    var sym = _bucketCurrency(d.currency_type);
    var money = function (v) { return sym + Number(v).toFixed(2); };
    var rows = '';
    if (d.detected_amount != null) {
        rows += '<tr><th scope="row">Amount</th><td>' + money(d.current_amount) + '</td>' +
                '<td>' + money(d.detected_amount) + '</td></tr>';
    }
    if (d.proposed_day) {
        rows += '<tr><th scope="row">Day</th><td>' + _escHtml(d.current_day || '') + '</td>' +
                '<td>' + _escHtml(d.proposed_day) + '</td></tr>';
    }
    return '<p class="drift-compare-lead"><strong>' + _escHtml(d.category_name) + '</strong>' +
               ' came through differently than forecasted, twice in a row.</p>' +
           '<table class="drift-compare">' +
               '<thead><tr><th></th><th>Forecasted</th><th>Came through</th></tr></thead>' +
               '<tbody>' + rows + '</tbody>' +
           '</table>' +
           '<p class="drift-compare-from">Change the recurring category to match the new transactions?' +
               ' <span class="drift-compare-when">From ' + _escHtml(d.effective_text) + '.</span></p>';
}

function showDriftPrompt(d) {
    return showConfirmModal({
        title: 'Has it changed?',
        message: '',
        bodyHtml: driftComparison(d),
        // Over the prompt it was answered in, if that is still open.
        stack: true,
        confirmText: 'Change it',
        cancelText: 'Leave it'
    }).then(function (yes) {
        // Keyed on the link, not the row: the row's id is a placeholder until
        // the flush worker has been round, and can change while this is open.
        var url = '/api/recurring-mismatches/' + (yes ? 'apply' : 'dismiss');
        return fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ recurring_table: d.recurring_table, recurring_id: d.recurring_id })
        })
            .then(function (r) { return r.json(); })
            .then(function (res) {
                if (!res || res.status !== 'success') {
                    showToast((res && res.message) || 'Could not save that.', 'error');
                    return false;
                }
                if (yes) { showToast(res.message || 'Changed.', 'success'); }
                // The recurring page marks the same row with a badge; it goes
                // with the answer, and a Yes redraws the page with the new
                // link under the old one.
                _removeBadge(d.recurring_id);
                if (yes && document.querySelector('tr[data-recurring-id]')) {
                    window.location.reload();
                }
                return yes;
            })
            .catch(function () { showToast('Could not reach the server.', 'error'); return false; });
    });
}

// A confirmation hands back a habit while the dialog it happened in is
// still open; the question goes on top of it straight away (stack: true).
// Several answered in quick succession are asked one at a time, in order.
var _driftQueue = [];
var _driftAsking = false;
function queueDriftPrompt(d) {
    _driftQueue.push(d);
    flushDriftPrompts();
}
function flushDriftPrompts() {
    if (_driftAsking || !_driftQueue.length) { return; }
    _driftAsking = true;
    showDriftPrompt(_driftQueue.shift()).then(function () {
        _driftAsking = false;
        flushDriftPrompts();
    });
}

function _removeBadge(recurringId) {
    var row = document.querySelector('tr[data-recurring-id="' + recurringId + '"]');
    if (row) {
        var badge = row.querySelector('.recurring-mismatch-badge');
        if (badge) badge.remove();
    }
}

function _escHtml(str) {
    if (!str) return '';
    var div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}


// ─── Recurring Suggestions (Suggested Recurring Categories) ──────────────────

/**
 * Build a human-readable cadence string from raw fields (for confirm modal text).
 */
function _formatSuggestionCadence(interval, unit, weekday, monthlyDay) {
    if (!interval || !unit) return '';
    var unitSingular = unit.replace(/s$/, '');
    var base = (interval == 1) ? 'Every ' + unitSingular : 'Every ' + interval + ' ' + unit;
    if (unitSingular === 'week' && weekday) {
        return base + ' on ' + weekday.charAt(0).toUpperCase() + weekday.slice(1) + 's';
    }
    if (unitSingular === 'month' && monthlyDay) {
        var suffix = _ordinalSuffix(monthlyDay);
        return base + ' on the ' + monthlyDay + suffix;
    }
    return base;
}

function _ordinalSuffix(n) {
    n = parseInt(n, 10);
    if (n >= 11 && n <= 13) return 'th';
    switch (n % 10) {
        case 1: return 'st';
        case 2: return 'nd';
        case 3: return 'rd';
        default: return 'th';
    }
}

/**
 * Build the cadence icon class based on unit (matches recurring table icons).
 */
function _cadenceIcon(unit) {
    var u = (unit || '').replace(/s$/, '');
    if (u === 'year') return 'fa-solid fa-calendars';
    if (u === 'month') return 'fa-solid fa-calendar-days';
    if (u === 'week') return 'fa-solid fa-calendar-week';
    return 'fa-solid fa-calendar-day';
}

/**
 * Build the cadence detail string (day/weekday line under the icon).
 */
function _cadenceDetailStr(unit, weekday, monthlyDay) {
    var u = (unit || '').replace(/s$/, '');
    if (u === 'month' && monthlyDay) return monthlyDay + '<sup>' + _ordinalSuffix(monthlyDay) + '</sup>';
    if (u === 'week' && weekday) {
        var map = {monday:'Mo',tuesday:'Tu',wednesday:'We',thursday:'Th',friday:'Fr',saturday:'Sa',sunday:'Su'};
        return map[weekday.toLowerCase()] || weekday;
    }
    return '';
}

/**
 * Fetch and render the suggested recurring categories as notification-style bubbles.
 * @param {string} suggestionType - 'recurring_income', 'recurring_expense', or 'recurring_c_expense'
 */
function initRecurringSuggestions(suggestionType) {
    fetch('/api/recurring-suggestions?suggestion_type=' + encodeURIComponent(suggestionType))
        .then(function(r) { return r.json(); })
        .then(function(data) {
            if (data.status !== 'success' || !data.suggestions || !data.suggestions.length) return;

            var section = document.getElementById('suggested-recurring-section');
            var list = document.getElementById('suggested-recurring-list');
            if (!section || !list) return;

            var currSym = _bucketCurrency(data.currency_type);

            var addUrlMap = {
                'recurring_income': '/add-recurring-income',
                'recurring_expense': '/add-recurring-expense',
                'recurring_c_expense': '/add-recurring-ca-expense'
            };

            data.suggestions.forEach(function(s) {
                var cadenceStr = _formatSuggestionCadence(
                    s.detected_cadence_interval, s.detected_cadence_unit,
                    s.detected_weekday, s.detected_monthly_day
                );
                var detail = _cadenceDetailStr(s.detected_cadence_unit, s.detected_weekday, s.detected_monthly_day);

                var bubble = document.createElement('div');
                bubble.className = 'suggestion-bubble';
                bubble.setAttribute('data-suggestion-id', s.id);
                bubble.innerHTML =
                    '<div class="suggestion-bubble-info">' +
                        '<span class="suggestion-category">' + _escHtml(s.category_name) + '</span>' +
                        '<span class="suggestion-mobile-type">Bill</span>' +
                    '</div>' +
                    '<div class="suggestion-type">Bill</div>' +
                    '<div class="suggestion-amount">' + currSym + parseFloat(s.detected_amount).toFixed(2) + '</div>' +
                    '<div class="suggestion-bubble-cadence">' +
                        '<span class="cadence-top">' + s.detected_cadence_interval + ' <i class="' + _cadenceIcon(s.detected_cadence_unit) + '"></i></span>' +
                        (detail ? '<span class="cadence-detail">' + detail + '</span>' : '') +
                    '</div>' +
                    '<div class="suggestion-bubble-actions">' +
                        '<button class="suggestion-action-btn suggestion-accept-btn" title="Create recurring entry"><i class="fa-solid fa-check"></i></button>' +
                        '<button class="suggestion-action-btn suggestion-dismiss-btn" title="Dismiss suggestion"><i class="fa-solid fa-xmark"></i></button>' +
                    '</div>';

                bubble.querySelector('.suggestion-accept-btn').addEventListener('click', function() {
                    _handleSuggestionAccept(s, suggestionType, addUrlMap[suggestionType], currSym, cadenceStr);
                });
                bubble.querySelector('.suggestion-dismiss-btn').addEventListener('click', function() {
                    _handleSuggestionDismiss(s.id);
                });

                list.appendChild(bubble);
            });

            section.style.display = '';
        })
        .catch(function(err) { console.error('Suggestions fetch error:', err); });
}

/**
 * Handle accepting a recurring suggestion: confirm modal → add recurring → dismiss suggestion.
 */
function _handleSuggestionAccept(s, suggestionType, addUrl, currSym, cadenceStr) {
    var msg = 'Create a recurring <strong>' + _escHtml(s.category_name) + '</strong> entry for <strong>' +
        currSym + parseFloat(s.detected_amount).toFixed(2) + '</strong> ' + _escHtml(cadenceStr) + '?';

    showConfirmModal({
        title: 'Add Recurring Entry',
        // The message is plain text; the names in bold need the body.
        message: '',
        bodyHtml: '<p>' + msg + '</p>',
        confirmText: 'Create',
        cancelText: 'Cancel',
        danger: false
    }).then(function(confirmed) {
        if (!confirmed) return;

        // Build payload
        var today = new Date().toISOString().slice(0, 10);
        var threeYears = new Date();
        threeYears.setFullYear(threeYears.getFullYear() + 3);
        var endDate = threeYears.toISOString().slice(0, 10);

        var payload = {
            category_id: s.category_id,
            amount: s.detected_amount,
            cadence_interval: s.detected_cadence_interval,
            cadence_unit: s.detected_cadence_unit,
            start_date: today,
            end_date: endDate,
            no_end_date: 1,
            wage_bill: 1
        };

        if (s.detected_cadence_unit === 'weeks' && s.detected_weekday) {
            payload.weekdays = [s.detected_weekday];
        }
        if (s.detected_cadence_unit === 'months' && s.detected_monthly_day) {
            payload.monthly_days = [String(s.detected_monthly_day)];
        }
        if (suggestionType === 'recurring_c_expense' && s.account_id) {
            payload.account_id = s.account_id;
        }

        fetch(addUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        })
        .then(function(r) { return r.json(); })
        .then(function(result) {
            if (result.status === 'success') {
                // Dismiss the suggestion
                return fetch('/api/recurring-suggestions/' + s.id + '/dismiss', { method: 'POST' })
                    .then(function() {
                        showToast('Recurring entry created!', 'success');
                        // Reload to show new entry in main table
                        setTimeout(function() { location.reload(); }, 600);
                    });
            } else {
                showToast(result.message || 'Failed to create recurring entry.', 'error');
            }
        })
        .catch(function(err) {
            showToast('Error creating entry.', 'error');
        });
    });
}

/**
 * Handle dismissing a recurring suggestion.
 */
function _handleSuggestionDismiss(suggestionId) {
    fetch('/api/recurring-suggestions/' + suggestionId + '/dismiss', { method: 'POST' })
        .then(function(r) { return r.json(); })
        .then(function(data) {
            if (data.status === 'success') {
                var bubble = document.querySelector('.suggestion-bubble[data-suggestion-id="' + suggestionId + '"]');
                if (bubble) bubble.remove();
                showToast('Suggestion dismissed', 'info');
                var list = document.getElementById('suggested-recurring-list');
                if (list && list.children.length === 0) {
                    var section = document.getElementById('suggested-recurring-section');
                    if (section) section.style.display = 'none';
                }
            }
        })
        .catch(function(err) {
            showToast('Error dismissing suggestion.', 'error');
        });
}

// ===== Styled Select Dropdown =====
// Gives a native <select> the same look as the add-entry fields on the daily
// dashboard: a compact trigger plus a real .category-dropdown list, so the open
// list matches (a native select's option list is drawn by the OS and cannot be
// styled at all, which is why the markup has to be replaced rather than themed).
//
// The <select> stays in the DOM and remains the source of truth. Choosing from
// the custom list sets select.value and dispatches a `change` event, so whatever
// handlers the page already assigned - including .onchange - keep working and no
// existing logic needs to know this enhancement exists.
//
// Idempotent: call it again after the select is repopulated and it just refreshes
// the label rather than building a second trigger.
function enhanceSelectAsDropdown(select) {
    if (typeof select === 'string') select = document.getElementById(select);
    if (!select) return;

    let wrap = select.closest('.styled-dropdown');
    let trigger, list;

    function syncLabel() {
        const opt = select.options[select.selectedIndex];
        // Fall back to the raw value so the trigger is never blank - a blank
        // one collapses to a caret-width sliver that cannot be clicked.
        trigger.textContent = opt ? opt.textContent : (select.value || '...');
    }

    function buildList() {
        list.innerHTML = '';
        Array.from(select.options).forEach(function (opt) {
            const item = document.createElement('div');
            item.className = 'category-dropdown-item';
            if (opt.selected) item.classList.add('is-selected');
            item.textContent = opt.textContent;
            item.addEventListener('click', function (e) {
                e.stopPropagation();
                select.value = opt.value;
                syncLabel();
                wrap.classList.remove('is-open');
                // Let the page's own handler react exactly as it would to a
                // real user interaction with the native control.
                select.dispatchEvent(new Event('change', { bubbles: true }));
            });
            list.appendChild(item);
        });
    }

    if (wrap) {
        trigger = wrap.querySelector('.styled-dropdown-trigger');
        list = wrap.querySelector('.styled-dropdown-list');
        syncLabel();
        return;
    }

    wrap = document.createElement('div');
    wrap.className = 'styled-dropdown';
    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(select);
    select.classList.add('styled-dropdown-native');

    trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'styled-dropdown-trigger';
    wrap.appendChild(trigger);

    list = document.createElement('div');
    list.className = 'category-dropdown styled-dropdown-list';
    wrap.appendChild(list);

    trigger.addEventListener('click', function (e) {
        e.stopPropagation();
        const wasOpen = wrap.classList.contains('is-open');
        // Only one of these open at a time.
        document.querySelectorAll('.styled-dropdown.is-open').forEach(function (w) {
            w.classList.remove('is-open');
        });
        if (!wasOpen) {
            // Re-read the options every time rather than trusting a cached
            // render: these selects are repopulated on every view change.
            syncLabel();
            buildList();
            wrap.classList.add('is-open');
        }
    });

    trigger.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') wrap.classList.remove('is-open');
    });

    document.addEventListener('click', function (e) {
        if (!wrap.contains(e.target)) wrap.classList.remove('is-open');
    });

    // Keep the label correct if the value is changed from elsewhere.
    select.addEventListener('change', syncLabel);

    // ...and when the options themselves are replaced. The dashboards rebuild
    // these lists on every view change, and the order in which that happens
    // relative to this enhancement is not guaranteed - without this the label
    // can be left empty, which renders as an unclickable sliver.
    if (typeof MutationObserver === 'function') {
        new MutationObserver(syncLabel).observe(select, { childList: true });
    }

    syncLabel();
}
// Safety net. The month/year pickers are enhanced from each dashboard's own
// populate function, but on the weekly and 3-month views that function only
// runs when updateView() is passed a section list containing "monthYearHeader",
// so a code path that updates other sections would leave the picker native.
// Enhancing again here on load is idempotent and makes the result independent
// of which path ran first.
document.addEventListener('DOMContentLoaded', function () {
    ['month-dropdown',
     'year-dropdown',
     'dashboard-m-month-dropdown',
     'dashboard-m-year-dropdown'].forEach(function (id) {
        if (document.getElementById(id)) enhanceSelectAsDropdown(id);
    });
});

// ===== End Styled Select Dropdown =====

/* ------------------------------------------- end-of-day bucket confirmation

   A bucket is a forecast entry. Until a user says what actually happened, it
   sits in their totals as though the money moved. This is the asking: once an
   evening, list what is outstanding and let each one be confirmed, corrected,
   deferred or dropped.

   Built on showConfirmModal rather than beside it. That helper already handles
   escape, the backdrop, focus and its own listener cleanup; a second modal
   would re-implement all four slightly differently and nobody would notice
   until one of them behaved oddly.
   ------------------------------------------------------------------------ */

var BUCKET_PROMPT_HOUR = 20;

function _bucketCurrency(code) {
    return code === "EUR" ? "\u20ac" : code === "GBP" ? "\u00a3" : "$";
}

function _bucketEscape(text) {
    // Goes into attributes as well as text, so quotes have to be escaped too.
    return escapeHtml(text);
}

function _bucketItemHtml(item, symbol) {
    var when = item.days_overdue === 0
        ? "due today"
        : item.days_overdue === 1 ? "1 day ago" : item.days_overdue + " days ago";
    // Named for direction, which is how the user thinks about it: money in is
    // a Wage, money out a Bill. The flexible kind splits the same way - income
    // that varies is Variable Income, spending you allot yourself an Allowance.
    var income = item.table === "income_entries";
    var credit = item.table === "c_expense_entries";
    // A bundle is neither: it is one planned purchase out of a named list,
    // so calling it a Bill told the user the wrong thing about what it is.
    var kind = item.is_bundle
        ? "Bundle"
        : item.wage_bill
            ? (income ? "Wage" : "Bill")
            : (income ? "Variable Income" : "Allowance");

    // "No" means "not yet, ask me tomorrow" - it defers the bucket to
    // tomorrow, or drops it if tomorrow already holds one for this category.
    //
    // That is a sensible answer for a Bill or a Wage, at any age. Those are
    // single obligations with a due date: one unpaid bill deferred is still
    // one unpaid bill, and it belongs in the forecast until it is paid or
    // skipped.
    //
    // It is never a sensible answer for an Allowance. An allowance is not
    // money due on its date - it is money you may spend on any day of its
    // period, anchored to the period's last day. So deferring it to tomorrow
    // always carries it over the boundary into the NEXT period, which already
    // has an allowance of its own: that period then holds two, and under the
    // depletion rule both are spendable. Answering "I have not spent this
    // week's" would hand you next week at double.
    //
    // An allowance that goes unspent is simply gone. Skip says exactly that,
    // so the row offers Yes and Skip and nothing else - rather than offering
    // No and having it silently mean Skip. Two buttons doing the same thing
    // is only untidy; a button that means something different from row to row
    // is a trap.
    //
    // Variable Income is left deferrable on purpose. It looks like an
    // allowance in the data - income with wage_bill 0 - but it is money
    // EXPECTED rather than money allotted, and income that has not arrived
    // yet may still arrive tomorrow.
    //
    // So is a one-off: a purchase planned for a date on a category with no
    // recurring plan at all. It reads as an allowance for want of a
    // recurring row to say otherwise, but there is no period for it to
    // carry into and no next bucket to collide with - it is one intention,
    // and "not yet" is a real answer about it.
    var deferrable = !!item.wage_bill || income || !!item.one_off;

    // Three tones, not two. Credit spending is money out, but it leaves a card
    // rather than the bank, and telling them apart at a glance is the point of
    // colouring the rows at all.
    var tone = credit ? "bucket-prompt-credit"
             : income ? "bucket-prompt-income"
             : "bucket-prompt-expense";


    // Which card, in the title rather than the meta line: "Groceries" on one
    // card is not "Groceries" on another, so the card is part of the name
    // rather than a detail about it.
    var title = credit && item.account_name
        ? _bucketEscape(item.account_name) + " - " + _bucketEscape(item.category_name)
        : _bucketEscape(item.category_name);
    // Which item, not just which bundle. A bundle bucket aggregates everything
    // planned for one date, so the trip's name and an amount say nothing about
    // what is actually being confirmed.
    if (item.is_bundle && item.bundle_item) {
        title += ': ' + _bucketEscape(item.bundle_item);
    }
    return "" +
      '<div class="bucket-prompt-item ' + tone + '" data-entry-id="' + _bucketEscape(item.entry_id) +
          '" data-table="' + _bucketEscape(item.table) + '"' +
          (deferrable ? '' : ' data-no-defer="1"') + '>' +
        '<div class="bucket-prompt-head">' +
          '<span class="bucket-prompt-cat">' + title + '</span>' +
          '<span class="bucket-prompt-amount">' + symbol +
              Number(item.amount).toFixed(2) + '</span>' +
        '</div>' +
        '<div class="bucket-prompt-meta">' + _bucketEscape(item.date) + ' \u00b7 ' +
            when + ' \u00b7 <span class="bucket-prompt-kind">' + kind + '</span></div>' +
        '<div class="bucket-prompt-actions">' +
          // Yes does not confirm outright - it opens the amount, because the
          // figure is the thing most likely to differ from the forecast, and
          // it is one tap either way.
          '<button type="button" class="bucket-prompt-btn bucket-prompt-yes" data-action="open_amount">Yes</button>' +
          (deferrable
            ? '<button type="button" class="bucket-prompt-btn" data-action="defer">No</button>'
            : '') +
          '<button type="button" class="bucket-prompt-btn bucket-prompt-skip" data-action="skip">Skip</button>' +
        '</div>' +
        '<div class="bucket-prompt-amount-row bucket-prompt-hidden">' +
          '<span class="bucket-prompt-symbol">' + symbol + '</span>' +
          '<input type="number" class="bucket-prompt-input" step="0.01" min="0" ' +
              'value="' + Number(item.amount).toFixed(2) + '" inputmode="decimal">' +
          '<button type="button" class="bucket-prompt-tick" data-action="came_through_amount" ' +
              'aria-label="Confirm this amount"><i class="fas fa-check"></i></button>' +
        '</div>' +
      '</div>';
}

function _bankIconButton(action, icon, says, on) {
    return '<button type="button" class="bucket-prompt-btn bucket-prompt-icon-btn' +
        (on ? ' bucket-prompt-icon-on' : '') + '" data-action="' + action + '" title="' + says + '"' +
        ' aria-label="' + says + '"><i class="fa-solid ' + icon + '"></i></button>';
}

function _paybackButton(on) {
    return _bankIconButton("payback", "fa-people-arrows",
                           on ? "Change who pays this back" : "Somebody pays part of this back", on);
}

function _paidBackHtml(planned, back, symbol) {
    // What comes back for a charge: a plan's halves in fields, changed with
    // the confirmation (payback.set_amounts), and what was set for the charge
    // itself, or has come, in words - its button changes those.
    planned = planned || []; back = back || [];
    if (!planned.length && !back.length) { return ''; }
    return '<div class="bucket-prompt-paybacks">' +
        '<span class="bucket-prompt-paybacks-label">Paid back</span>' +
        planned.map(function (p) {
            return '<label class="bucket-prompt-payback">' +
                     '<span class="bucket-prompt-payback-name">' + _bucketEscape(p.name) + '</span>' +
                     '<span class="bucket-prompt-payback-field">' + symbol +
                       '<input type="number" class="bucket-prompt-payback-amount" min="0" step="0.01"' +
                           ' inputmode="decimal" data-category-id="' + _bucketEscape(p.category_id) + '"' +
                           ' value="' + Number(p.amount || 0).toFixed(2) + '"' +
                           ' aria-label="' + _bucketEscape(p.name) + ' pays back"></span>' +
                   '</label>';
        }).join("") +
        back.map(function (l) {
            return '<span class="bucket-prompt-payback-line">' + _bucketEscape(paybacks.says(l, symbol)) + '</span>';
        }).join("") +
      '</div>';
}

function _bankItemHtml(item, symbol) {
    // A row from the bank. The money has moved, so the only question is
    // which category it was: the guess fills the field, the same category
    // picker as everywhere else (search, icons, Create "x") offers the rest
    // with the forecast each would consume, and one button says "that's
    // right" - or "this one instead", if the field was changed.
    var income = item.entry_type === "income";
    var credit = item.entry_type === "c_expense";
    var tone = credit ? "bucket-prompt-credit"
             : income ? "bucket-prompt-income"
             : "bucket-prompt-expense";
    var title = _bucketEscape(item.merchant_name || item.description || "Bank transaction");
    if (credit && item.card_name) { title = _bucketEscape(item.card_name) + " - " + title; }
    var source = item.source === "memory" ? "remembered"
               : item.source === "claude" ? "Claude's guess"
               : item.source === "amount" ? "matched a forecast"
               : item.source === "record" ? "an entry you recorded"
               : "no guess";
    var note = "";
    if (item.forecast && item.forecast.amount != null &&
            Math.abs(Number(item.forecast.amount) - Number(item.amount)) >= 0.005) {
        // The forecast it consumed said a different figure; the bank's won.
        note = " · forecast was " + symbol + Number(item.forecast.amount).toFixed(2);
    }
    _bankRowChoices[String(item.transaction_id)] = {
        choices: (item.choices || []).slice(),
        symbol: symbol,
        entryType: item.entry_type,
        creditAccountId: item.credit_account_id == null ? null : item.credit_account_id,
        // The guess and where it came from: the list pins it on top, with
        // an icon for its source.
        guessId: item.category_id == null ? null : String(item.category_id),
        source: item.source || null,
        amount: Number(item.amount) || 0
    };
    var guessId = item.category_id == null ? "" : String(item.category_id);
    // A charge split on arrival shows its lines instead of one category. The
    // hidden id stays, naming the first: Confirm answers for all of them.
    var parts = item.split || [];
    var choose = parts.length
        ? '<ul class="bucket-prompt-parts">' + parts.map(function (p) {
              return '<li data-payback-entry="' + _bucketEscape(p.entry_id) + '">' +
                     '<span class="bucket-prompt-part-name">' + _bucketEscape(p.category_name) +
                         (p['for'] ? ' <span class="payback-note">back from ' + _bucketEscape(p['for']) + '</span>' : '') + '</span>' +
                     '<span class="bucket-prompt-part-amount">' + symbol + Number(p.amount).toFixed(2) + '</span>' +
                     (income ? '' : _paybackButton((p.back || []).length)) +
                     _paidBackHtml([], p.back, symbol) + '</li>';
          }).join("") + '</ul>'
        : '<div class="bucket-prompt-picker">' +
            '<input type="text" class="bucket-prompt-category-input" placeholder="Type to search..."' +
                ' autocomplete="off" aria-label="Category" value="' + _bucketEscape(item.category_name || "") + '">' +
          '</div>';
    // A bill someone pays part of back (payback.py): what is expected back
    // for this charge, which the person can change before confirming.
    var planned = item.paybacks || [], own = item.back || [];
    var back = parts.length ? '' : _paidBackHtml(planned, own, symbol);
    return "" +
      '<div class="bucket-prompt-item bucket-prompt-bank ' + tone + '" data-bank="1"' +
          ' data-entry-id="' + _bucketEscape(item.entry_id) + '"' +
          ' data-table="' + _bucketEscape(item.table) + '"' +
          ' data-entry-type="' + _bucketEscape(item.entry_type) + '"' +
          ' data-transaction-id="' + _bucketEscape(item.transaction_id) + '"' +
          ' data-payback-entry="' + _bucketEscape(item.entry_id) + '">' +
        '<div class="bucket-prompt-head">' +
          '<span class="bucket-prompt-cat">' + title + '</span>' +
          '<span class="bucket-prompt-amount">' + symbol + Number(item.amount).toFixed(2) + '</span>' +
        '</div>' +
        '<div class="bucket-prompt-meta">' + _bucketEscape(item.account_name) + ' · ' +
            _bucketEscape(item.date) + ' · <span class="bucket-prompt-source">' + source + '</span>' + note + '</div>' +
        back +
        '<div class="bucket-prompt-actions bucket-prompt-choose">' +
          choose +
          '<input type="hidden" class="bucket-prompt-category-id" value="' + _bucketEscape(guessId) + '">' +
          _bankIconButton("split", "fa-scissors", parts.length ? "Change the split" : "Split this charge", parts.length) +
          (income || parts.length ? '' : _paybackButton(planned.length + own.length)) +
          '<button type="button" class="bucket-prompt-btn bucket-prompt-yes" data-action="categorise">Confirm</button>' +
        '</div>' +
      '</div>';
}

/* ---- the category picker on a bank row ------------------------------------

   The same picker every entry form has - a field you type into, a list with
   the matches first, Create "x" when nothing matches exactly, a rule, then
   the rest - built here from the choices the server sent with each row, so
   a card's row only ever offers that card's categories.

   The list hangs off the body, position: fixed, placed against the field.
   Inside the dialog it would be clipped: the list of rows scrolls, and an
   absolutely positioned dropdown cannot escape a scrolling ancestor.
   -------------------------------------------------------------------------- */

// What each row may be filed under, keyed by the bank's transaction id, plus
// the currency symbol and which direction (and card) the row belongs to.
var _bankRowChoices = {};
// The one open list, or null, and the field it hangs from. One at a time:
// opening a second closes the first.
var _bankDropdown = null;
var _bankDropdownInput = null;
// Set when a category was created from the prompt. The page behind holds
// its category lists in arrays this file cannot reach, so it cannot draw an
// entry filed under a category it has never heard of - the page reloads once
// the dialog closes instead.
var bucketPromptCategoryCreated = false;
// A bank row that asked for a recurring category: the add-recurring form's
// answer is held here, keyed by transaction id, until the row is confirmed -
// Confirm is what creates it. And which row the prompt should show as set to
// that pending name when it opens again after the form.
var _bankRowPending = {};
var _bucketPromptPreselect = null;

function _bankDropdownHide() {
    if (_bankDropdown) {
        _bankDropdown.remove();
        _bankDropdown = null;
    }
    _bankDropdownInput = null;
}

function _bankDropdownPlace(input) {
    if (!_bankDropdown) { return; }
    var r = input.getBoundingClientRect();
    _bankDropdown.style.left = r.left + "px";
    _bankDropdown.style.top = (r.bottom + 2) + "px";
    _bankDropdown.style.width = r.width + "px";
    // As tall as the room below the field allows, and never so short that
    // it cannot be scrolled sensibly.
    _bankDropdown.style.maxHeight = Math.max(150, window.innerHeight - r.bottom - 20) + "px";
}

function _bankShortDate(iso) {
    // "2026-09-18" -> "Sep 18", in the viewer's language; the raw date if
    // it does not parse.
    var d = iso ? new Date(String(iso).slice(0, 10) + "T00:00:00") : null;
    if (!d || isNaN(d.getTime())) { return escapeHtml(iso || ""); }
    return escapeHtml(d.toLocaleDateString(undefined, { month: "short", day: "numeric" }));
}

function _bankSourceIcon(source) {
    // Who made the guess. The robot is Claude; the memory is what the
    // person confirmed before; the target is a forecast matched by amount.
    if (source === "claude") { return '<i class="fa-regular fa-robot category-icon bucket-prompt-guess-icon" title="Claude\'s guess"></i>'; }
    if (source === "memory") { return '<i class="fa-regular fa-brain category-icon bucket-prompt-guess-icon" title="Remembered from last time"></i>'; }
    if (source === "amount") { return '<i class="fa-regular fa-bullseye category-icon bucket-prompt-guess-icon" title="Matched a forecast by amount"></i>'; }
    if (source === "record") { return '<i class="fa-regular fa-pen-to-square category-icon bucket-prompt-guess-icon" title="An entry you recorded yourself"></i>'; }
    return "";
}

function _bankChoiceHtml(c, symbol, source) {
    // Name and note in one box, so a search row (a flex row) cannot wrap
    // the name around the note. A category with a forecast this row would
    // draw on shows the forecast as the dashboard does: its date and what
    // is left of it, with the spent/remaining bar underneath.
    var icon = source ? _bankSourceIcon(source) : getCategoryIcon(c);
    var html = icon + ' <span class="bucket-prompt-choice">' + escapeHtml(c.name);
    var f = c.forecast;
    if (f && f.amount != null) {
        var left = Number(f.amount) || 0;
        var original = Number(f.original) || left;
        var spent = original > 0 ? Math.min(100, Math.max(0, (original - left) / original * 100)) : 0;
        html += '<span class="bucket-prompt-forecast">' + _bankShortDate(f.date) + ' · ' +
            escapeHtml(symbol) + left.toFixed(2) +
            (original > left + 0.005 ? ' of ' + escapeHtml(symbol) + original.toFixed(2) : '') +
            ' left</span>' +
            '<span class="bucket-prompt-bucketbar"><span class="bucket-prompt-bucketbar-spent" style="width:' +
            spent.toFixed(1) + '%"></span><span class="bucket-prompt-bucketbar-left"></span></span>';
    }
    return html + '</span>';
}

function _bankRowInfo(row) {
    return _bankRowChoices[row.getAttribute("data-transaction-id")] ||
        { choices: [], symbol: "", entryType: row.getAttribute("data-entry-type"), creditAccountId: null };
}

function _bankRowCategoryId(row) {
    // The id behind the field. Typing clears it; picking from the list sets
    // it; text that happens to spell a category exactly counts as picking it.
    var input = row.querySelector(".bucket-prompt-category-input");
    var hidden = row.querySelector(".bucket-prompt-category-id");
    if (!hidden) { return null; }
    if (hidden.value) { return hidden.value; }
    if (!input) { return null; }
    var typed = input.value.trim().toLowerCase();
    if (!typed) { return null; }
    var hit = _bankRowInfo(row).choices.filter(function (c) {
        return String(c.name).toLowerCase() === typed;
    })[0];
    if (hit) {
        hidden.value = String(hit.category_id);
        return hidden.value;
    }
    return null;
}

function showBankCategoryDropdown(row, searchText) {
    // A row of the prompt, or a line of the split editor (showSplitEditor).
    var input = row.querySelector(".bucket-prompt-category-input, .split-line-category");
    var hidden = row.querySelector(".bucket-prompt-category-id, .split-line-category-id");
    if (!input || !hidden) { return; }
    var info = _bankRowInfo(row);
    var cats = info.choices;
    _bankDropdownHide();

    var typed = (searchText || "").trim();
    var q = typed.toLowerCase();
    // The guess sits on top, whatever is typed, and leaves the lists below
    // so it is not offered twice. Only a real guess: the plain default
    // (Uncategorized, no source) is just a category like the others.
    var guess = info.source && info.guessId
        ? cats.filter(function (c) { return String(c.category_id) === info.guessId; })[0] : null;
    var others = guess ? cats.filter(function (c) { return c !== guess; }) : cats;
    var matching = q ? others.filter(function (c) { return String(c.name).toLowerCase().indexOf(q) !== -1; }) : [];
    var matched = {};
    matching.forEach(function (c) { matched[String(c.category_id)] = true; });
    var rest = q ? others.filter(function (c) { return !matched[String(c.category_id)]; }) : others;
    var exact = cats.some(function (c) { return String(c.name).toLowerCase() === q; });

    var list = document.createElement("div");
    list.className = "category-dropdown bucket-prompt-dropdown";

    function pick(c) {
        input.value = c.name;
        hidden.value = String(c.category_id);
        _bankDropdownHide();
        if (typeof info.onPick === "function") { info.onPick(row, c); }
    }
    function add(c, isMatch, source) {
        var d = document.createElement("div");
        d.className = "category-dropdown-item" + (isMatch ? " search-result" : "") + (source ? " bucket-prompt-guess" : "");
        d.innerHTML = (isMatch ? '<i class="fa-solid fa-magnifying-glass search-icon"></i> ' : "") +
            _bankChoiceHtml(c, info.symbol, source);
        d.addEventListener("click", function () { pick(c); });
        list.appendChild(d);
    }

    if (guess) { add(guess, false, info.source); }
    matching.forEach(function (c) { add(c, true); });
    if (typed && !exact && !info.noCreate) {
        var create = document.createElement("div");
        create.className = "category-dropdown-item create-new-category";
        create.innerHTML = '<i class="fa-solid fa-plus"></i> Create "' + escapeHtml(typed) + '"';
        create.addEventListener("click", function (ev) {
            // Not yet: a new category is one of two things, and the question
            // is asked here in the list rather than in a dialog. The prompt
            // is itself the shared dialog, and a second one would take its
            // place - so the one item becomes two.
            ev.stopPropagation();
            var manual = document.createElement("div");
            manual.className = "category-dropdown-item create-new-category";
            manual.innerHTML = '<i class="fa-solid fa-plus"></i> Create "' + escapeHtml(typed) + '" as a manual category';
            manual.addEventListener("click", function () {
                // Not yet: the category is made when the row is confirmed
                // (see _bankRowCategoryOrCreate), so a name typed and then
                // abandoned creates nothing.
                input.value = typed;
                hidden.value = "";
                input.dataset.createNew = "true";
                _bankDropdownHide();
            });
            var recurring = document.createElement("div");
            recurring.className = "category-dropdown-item create-new-category";
            recurring.innerHTML = '<i class="fa-solid fa-rotate"></i> Create "' + escapeHtml(typed) + '" as a recurring category…';
            recurring.addEventListener("click", function () { createBankRowRecurring(row, typed); });
            list.replaceChild(manual, create);
            list.insertBefore(recurring, manual.nextSibling);
        });
        list.appendChild(create);
    }
    if ((q || guess) && list.children.length && rest.length) {
        var sep = document.createElement("div");
        sep.className = "dropdown-separator";
        list.appendChild(sep);
    }
    rest.forEach(function (c) { add(c, false); });
    if (!list.children.length) { return; }

    document.body.appendChild(list);
    _bankDropdown = list;
    _bankDropdownInput = input;
    _bankDropdownPlace(input);
}

function createBankRowRecurring(row, name) {
    // A recurring category from a bank row: the add-recurring form the
    // dashboards carry, with the name and the transaction's amount filled
    // in and the rest for the person. Its answer is not sent - it is held
    // on the row (see _bankRowPending), and the row's Confirm creates the
    // recurring entry and files the transaction in it, in that order.
    var info = _bankRowInfo(row);
    var type = info.entryType === "income" ? "income"
             : info.entryType === "c_expense" ? "ca" : "expense";
    var txn = row.getAttribute("data-transaction-id");
    _bankDropdownHide();
    if (!recurringModalAvailable(type)) {
        // This page has no recurring form - the week and three-month
        // dashboards carry it - so the week view opens it on arrival (see
        // the DOMContentLoaded handler below) and the prompt continues there.
        var q = new URLSearchParams({ recurring: type, category: name });
        if (txn) { q.set("reopen", txn); }
        if (type === "ca" && info.creditAccountId != null) { q.set("account", String(info.creditAccountId)); }
        if (info.amount) { q.set("amount", String(info.amount)); }
        window.location.href = "/dashboard?" + q.toString();
        return;
    }
    // The prompt is the shared dialog, so it steps aside first - into its
    // corner bubble, the way any close does - and the form takes the screen.
    var body = document.getElementById("generic-confirm-body");
    if (body && typeof body.__bucketClose === "function") { body.__bucketClose(false); }
    openRecurringModalFor(type, name, info.creditAccountId, txn, null, info.amount);
}

function recurringModalAvailable(type) {
    var id = type === "income" ? "add-income-modal" : type === "ca" ? "add-ca-modal" : "add-expense-modal";
    return !!document.getElementById(id);
}

function openRecurringModalFor(type, name, accountId, reopenTxn, categoryId, amount) {
    // The add-recurring form (templates/recurring_modal.html), opened the
    // way the dashboards' own button opens it - reset, dated today - with
    // the category name filled in. The name is enough: the route creates
    // the category when no id comes with it.
    var ids = type === "income"
        ? { modal: "add-income-modal", form: "add-recurring-income-form", input: "category_name",
            hidden: "income-category-id-hidden", start: "start_date", noEnd: "no-end-date-checkbox",
            end: "end_date", state: "updateIncomeEndDateState" }
        : type === "ca"
        ? { modal: "add-ca-modal", form: "add-recurring-ca-form", input: "ca-category-input",
            hidden: "ca-category-id-hidden", start: "ca-start-date", noEnd: "ca-no-end-date-checkbox",
            end: "ca-end-date", state: "updateCaEndDateState" }
        : { modal: "add-expense-modal", form: "add-recurring-expense-form", input: "expense-category_name",
            hidden: "expense-category-id-hidden", start: "expense-start_date", noEnd: "expense-no-end-date-checkbox",
            end: "expense-end_date", state: "updateExpenseEndDateState" };
    var modal = document.getElementById(ids.modal);
    var form = document.getElementById(ids.form);
    if (!modal || !form) { return false; }
    var el = function (id) { return document.getElementById(id); };
    form.reset();
    var now = new Date();
    var today = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" +
        String(now.getDate()).padStart(2, "0");
    if (el(ids.start)) { el(ids.start).value = today; }
    if (el(ids.noEnd)) { el(ids.noEnd).checked = false; }
    if (el(ids.end)) { el(ids.end).value = ""; }
    if (el(ids.hidden)) {
        // A card's form insists on a category id, and its picker offers no
        // Create: a placeholder gets the form past that check, and the
        // row's Confirm makes the category and puts the real id in.
        el(ids.hidden).value = categoryId != null ? String(categoryId)
                             : (type === "ca" && reopenTxn ? "__pending__" : "");
    }
    if (el(ids.input)) {
        el(ids.input).value = name || "";
        // What the form's own Create "x" sets: without it, the field clears
        // itself on blur as an abandoned search.
        if (categoryId == null) { el(ids.input).dataset.createNew = "true"; }
    }
    if (type === "ca" && accountId != null && el("ca-account-id")) { el("ca-account-id").value = String(accountId); }
    if (typeof window[ids.state] === "function") { window[ids.state](); }
    if (reopenTxn) {
        // The form hands its answer here instead of sending it (the hook is
        // read in recurring_modal.html just before its request). It is held
        // on the row, and the prompt opens again with the row showing the
        // name; the row's Confirm is what creates it. A form closed without
        // submitting is reset by whatever opens it next, which drops the hook.
        form.__recurringCapture = function (formData) {
            form.__recurringCapture = null;
            modal.style.display = "none";
            form.reset();
            _bankRowPending[String(reopenTxn)] = { type: type, name: name, formData: formData };
            _bucketPromptPreselect = { transaction_id: reopenTxn, name: name, pending: true };
            if (typeof openBucketPrompt === "function") { openBucketPrompt(); }
        };
        form.addEventListener("reset", function () { form.__recurringCapture = null; }, { once: true });
    } else {
        form.__recurringCapture = null;
    }
    modal.style.display = "flex";
    // The amount, not the category: focusing the category field opens its
    // picker over a name that is already settled.
    var amountEl = el(type === "income" ? "amount" : type === "ca" ? "ca-amount" : "expense-amount");
    if (amountEl) {
        // The amount is the transaction's, and stays so: the recurring
        // entry is being made for a figure the bank has already reported,
        // not for a guess at one. Locked, and unlocked again the next time
        // the form is reset for its ordinary use.
        var fixed = amount != null && !isNaN(Number(amount)) && Number(amount) > 0;
        if (fixed) {
            amountEl.value = Number(amount).toFixed(2);
            amountEl.readOnly = true;
            amountEl.setAttribute("tabindex", "-1");
            form.addEventListener("reset", function () {
                amountEl.readOnly = false;
                amountEl.removeAttribute("tabindex");
            }, { once: true });
        }
        var focusEl = fixed ? el(type === "income" ? "cadence-interval" : type === "ca" ? "ca-cadence-interval" : "expense-cadence-interval") : amountEl;
        if (focusEl) { try { focusEl.focus(); } catch (e) {} }
    }
    return true;
}

document.addEventListener("DOMContentLoaded", function () {
    // Arriving from a bank row on a page that had no recurring form.
    var params = new URLSearchParams(window.location.search);
    if (params.get("recurring") && params.get("category")) {
        if (openRecurringModalFor(params.get("recurring"), params.get("category"),
                                  params.get("account"), params.get("reopen"), params.get("category_id"),
                                  params.get("amount"))) {
            window.history.replaceState({}, document.title, window.location.pathname);
        }
    }
});

function _postPendingRecurring(row, pending) {
    // The held recurring form, sent now. Resolves to the id of the category
    // it made - the one the row is then filed in - or null.
    var url = pending.type === "income" ? "/add-recurring-income"
            : pending.type === "ca" ? "/add-recurring-ca-expense" : "/add-recurring-expense";
    var data = Object.assign({}, pending.formData);
    var first = Promise.resolve(null);
    if (pending.type === "ca") {
        // The card's form only takes a category the card has, so the
        // category is made first - now, at Confirm - and the form's
        // placeholder replaced with it.
        first = createBankRowCategory(row, pending.name).then(function (ok) {
            if (!ok) { return null; }
            var hidden = row.querySelector(".bucket-prompt-category-id");
            return hidden && hidden.value ? hidden.value : null;
        });
    }
    return first.then(function (cardCategoryId) {
        if (pending.type === "ca") {
            if (cardCategoryId == null) { return null; }
            data.category_id = cardCategoryId;
        }
        return fetch(url, { method: "POST", headers: { "Content-Type": "application/json" },
                            body: JSON.stringify(data) })
          .then(function (r) { return r.json(); })
          .then(function (res) {
            if (!res || res.status !== "success") {
                showToast((res && res.message) || "Could not create the recurring entry.", "error");
                return null;
            }
            if (pending.type === "ca") { return cardCategoryId; }
            // The route answers with the id it held at the time, which for a
            // category made in that same request is a temporary one. The
            // prompt's own listing is read again instead: by now the flush
            // has given the category its real id, and the row's choices
            // carry it under the name the form was filled in for.
            var txn = String(row.getAttribute("data-transaction-id"));
            return fetchBucketPending()
              .then(function (d) {
                var item = ((d && d.bank_items) || []).filter(function (i) {
                    return String(i.transaction_id) === txn; })[0];
                if (item) {
                    var info = _bankRowInfo(row);
                    info.choices = (item.choices || []).slice();
                }
                var hit = item && (item.choices || []).filter(function (c) {
                    return String(c.name).toLowerCase() === String(pending.name).toLowerCase(); })[0];
                if (hit && Number(hit.category_id) > 0) { return String(hit.category_id); }
                return res.category_id != null && Number(res.category_id) > 0 ? String(res.category_id) : null;
              });
          })
          .catch(function () { showToast("Could not reach the server.", "error"); return null; });
    });
}

function _bankRowCategoryOrCreate(row) {
    // The id behind the field - or, when the field holds a name picked as
    // Create "x", the id of the category made now for it. Creation waits
    // for this moment on purpose: confirming the row is the act, and a
    // name typed and abandoned creates nothing. Resolves to null when
    // there is nothing to confirm with.
    var chosen = _bankRowCategoryId(row);
    if (chosen != null) { return Promise.resolve(chosen); }
    var input = row.querySelector(".bucket-prompt-category-input");
    var name = input ? input.value.trim() : "";
    var mode = input ? input.dataset.createNew : "";
    if (!input || !name || (mode !== "true" && mode !== "recurring")) { return Promise.resolve(null); }
    if (mode === "recurring") {
        var txn = String(row.getAttribute("data-transaction-id"));
        var pending = _bankRowPending[txn];
        if (!pending) { return Promise.resolve(null); }
        return _postPendingRecurring(row, pending).then(function (categoryId) {
            if (categoryId == null) { return null; }
            delete _bankRowPending[txn];
            input.dataset.createNew = "";
            var hidden = row.querySelector(".bucket-prompt-category-id");
            if (hidden) { hidden.value = String(categoryId); }
            // The page cannot draw entries in a category it does not hold,
            // let alone the recurring ones just made: reload on close.
            bucketPromptCategoryCreated = true;
            return String(categoryId);
        });
    }
    return createBankRowCategory(row, name).then(function (ok) {
        if (!ok) { return null; }
        input.dataset.createNew = "";
        return _bankRowCategoryId(row);
    });
}

function createBankRowCategory(row, name) {
    // Create "x" from a bank row: the same routes the entry forms use. A
    // card's row files under the card's own copy of the new category, which
    // the expense route creates alongside and reports per card.
    var info = _bankRowInfo(row);
    var input = row.querySelector(".bucket-prompt-category-input");
    var hidden = row.querySelector(".bucket-prompt-category-id");
    var url = info.entryType === "income" ? "/add_income_category" : "/add_expense_category";
    var form = new FormData();
    form.append("name", name);
    _bankDropdownHide();
    row.classList.add("bucket-prompt-busy");
    return fetch(url, { method: "POST", body: form })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        row.classList.remove("bucket-prompt-busy");
        if (!res || res.status !== "success") {
            showToast((res && res.message) || "Could not create that category.", "error");
            return false;
        }
        var perCard = res.c_expense_categories || {};
        function idFor(other) {
            if (other.entryType !== "c_expense") { return res.new_category_id; }
            return other.creditAccountId == null ? null : (perCard[other.creditAccountId] || null);
        }
        // Every row of the same direction can use it now, not just this one.
        Object.keys(_bankRowChoices).forEach(function (key) {
            var other = _bankRowChoices[key];
            if (other.entryType !== info.entryType) { return; }
            var id = idFor(other);
            if (id == null) { return; }
            other.choices.push({ category_id: id, name: name, forecast: null });
            other.choices.sort(function (a, b) {
                return String(a.name).toLowerCase().localeCompare(String(b.name).toLowerCase());
            });
        });
        var mine = idFor(info);
        if (mine == null) {
            showToast("The category was created, but this card has no copy of it yet.", "error");
            return false;
        }
        if (input) { input.value = name; }
        if (hidden) { hidden.value = String(mine); }
        bucketPromptCategoryCreated = true;
        return true;
      })
      .catch(function () {
        row.classList.remove("bucket-prompt-busy");
        showToast("Could not reach the server.", "error");
        return false;
      });
}

// A click anywhere else closes the list. Scrolling and resizing move it
// with its field instead: the dialog scrolls a field into view as it takes
// focus, and a list that closed on that was gone before it was seen.
document.addEventListener("click", function (e) {
    if (!_bankDropdown) { return; }
    if (_bankDropdown.contains(e.target)) { return; }
    if (e.target.closest && e.target.closest(".bucket-prompt-category-input, .split-line-category")) { return; }
    _bankDropdownHide();
});
window.addEventListener("scroll", function (e) {
    if (_bankDropdown && _bankDropdownInput && e.target !== _bankDropdown) {
        _bankDropdownPlace(_bankDropdownInput);
    }
}, true);
window.addEventListener("resize", function () {
    if (_bankDropdown && _bankDropdownInput) { _bankDropdownPlace(_bankDropdownInput); }
});

function _bankRowPaybacks(row, categoryId) {
    // What the person says comes back for this charge - only for the bill
    // the row was guessed as; filed somewhere else, the figures were not
    // about the bill it now pays.
    var info = _bankRowInfo(row);
    var inputs = row.querySelectorAll(".bucket-prompt-payback-amount");
    if (!inputs.length || String(categoryId) !== String(info.guessId)) { return null; }
    var out = {};
    Array.prototype.forEach.call(inputs, function (input) {
        var v = parseFloat(input.value);
        out[input.getAttribute("data-category-id")] = isNaN(v) || v < 0 ? 0 : v;
    });
    return out;
}

function categoriseBankRow(row, categoryId) {
    // One bank row answered: the guessed category kept, or another chosen.
    // Resolves to whether it was saved; the caller removes the row.
    var body = {
        transaction_id: row.getAttribute("data-transaction-id"),
        entry_id: row.getAttribute("data-entry-id"),
        entry_type: row.getAttribute("data-entry-type"),
        category_id: categoryId
    };
    var paidBack = _bankRowPaybacks(row, categoryId);
    if (paidBack) { body.paybacks = paidBack; }
    return fetch("/bank/confirm-transaction", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
    }).then(function (r) { return r.json(); })
      .then(function (res) {
        if (!res || res.status !== "success") {
            showToast((res && res.message) || "Could not save that.", "error");
            return false;
        }
        if (res.change) {
            (res.change.parts || [res.change]).forEach(function (c) { bucketPromptChanges.push(c); });
            // A forecast the guess had consumed is back on the page too.
            if (res.change.restored) { bucketPromptChanges.push(res.change.restored); }
            scheduleBucketRefresh();
        }
        // The last row answered: the balances were matched to the bank.
        if (res.note) { showToast(res.note, "info", 6000); }
        (res.drifts || (res.drift ? [res.drift] : [])).forEach(function (d) { queueDriftPrompt(d); });
        // The last one confirmed takes the bell's notification with it, and
        // so its unread dot (bank_import.refresh_notification).
        if (res.remaining === 0 && typeof refreshNotificationBadge === "function") { refreshNotificationBadge(); }
        return true;
      })
      .catch(function () {
        showToast("Could not reach the server.", "error");
        return false;
      });
}

/* ---- splitting a bank charge ----------------------------------------------

   One charge for several things - rent and utilities in one - filed under a
   category for each (bank_split.py). The same editor opens from a row of the
   prompt, stacked over it, and from an entry on the daily view.

   The lines add up to the bank's figure and always do: one of them takes
   what the others leave, so its amount is worked out rather than typed. The
   confirm button stays off until every line has a category and an amount
   above zero.
   -------------------------------------------------------------------------- */

var _splitEditorOpen = false;
var SPLIT_MAX_LINES = 10;     // bank_split.MAX_PARTS

function showSplitEditor(transactionId, symbol) {
    // Resolves to whether something was saved. One at a time: a second press
    // while the first is being fetched would open a second over it.
    if (_splitEditorOpen) { return Promise.resolve(false); }
    _splitEditorOpen = true;
    return fetch("/api/bank/split?transaction_id=" + encodeURIComponent(transactionId), { headers: { "Accept": "application/json" } })
        .then(function (r) { return r.json(); })
        .then(function (res) {
            if (!res || res.status !== "success") {
                showToast((res && res.message) || "Could not open the split.", "error");
                return false;
            }
            return _splitEditorRound(res.item, symbol || "$", {
                lines: res.item.lines, rest: res.item.rest, remember: true
            });
        })
        .catch(function () {
            showToast("Could not reach the server.", "error");
            return false;
        })
        .then(function (saved) {
            _splitEditorOpen = false;
            return saved;
        });
}

function _splitCents(value) {
    var n = Math.round(Number(value) * 100);
    return isFinite(n) ? n : 0;
}

function _splitLineHtml(key, line, symbol, name) {
    return '<div class="split-line" data-transaction-id="' + _bucketEscape(key) + '">' +
        '<div class="split-line-row">' +
          '<div class="split-line-picker">' +
            '<input type="text" class="split-line-category" placeholder="Category" autocomplete="off"' +
                ' aria-label="Category" value="' + _bucketEscape(name || "") + '">' +
            '<input type="hidden" class="split-line-category-id" value="' +
                _bucketEscape(line.category_id == null ? "" : String(line.category_id)) + '">' +
          '</div>' +
          '<span class="split-line-symbol">' + symbol + '</span>' +
          '<input type="number" class="split-line-amount" step="0.01" min="0" inputmode="decimal"' +
              ' aria-label="Amount" value="' + (line.amount == null ? "" : Number(line.amount).toFixed(2)) + '">' +
          '<button type="button" class="split-line-btn" data-split="remove" aria-label="Remove this line">' +
              '<i class="fa-solid fa-xmark"></i></button>' +
        '</div>' +
        '<label class="split-line-rest"><input type="radio" name="split-rest" class="split-line-rest-input">' +
            '<span>Takes the rest</span></label>' +
        '<p class="split-line-note bucket-prompt-hidden"></p>' +
      '</div>';
}

function _splitEditorRound(item, symbol, state) {
    // One opening of the dialog. The answer is sent once it has closed; a
    // refusal opens it again with the lines as they were.
    var key = "split:" + item.transaction_id;
    var byId = {};
    (item.choices || []).forEach(function (c) { byId[String(c.category_id)] = c; });
    var total = _splitCents(item.amount);
    var answer = null;      // what the confirm button would send
    var closed = false;     // the body is shared: no late answer may draw in it
    var unsplit = false;

    var merchant = item.merchant_name || item.description || "Bank transaction";
    var body =
        '<div class="split-editor">' +
          '<div class="split-lines"></div>' +
          '<div class="split-editor-foot">' +
            '<button type="button" class="bucket-prompt-btn" data-split="add">' +
                '<i class="fa-solid fa-plus"></i> Add a line</button>' +
            '<span class="split-editor-left"></span>' +
          '</div>' +
          '<label class="split-editor-remember"><input type="checkbox" class="split-editor-remember-input"' +
              (state.remember ? " checked" : "") + '><span>Split it this way next time</span></label>' +
          '<p class="split-editor-status bucket-prompt-hidden" role="status"></p>' +
          (item.is_split
            ? '<button type="button" class="split-editor-undo" data-split="undo">Put back as one entry</button>' : "") +
        '</div>';

    return showConfirmModal({
        title: "Split this charge",
        message: merchant + " · " + item.date + " · " + symbol + (total / 100).toFixed(2),
        bodyHtml: body,
        confirmText: "Save split",
        stack: true,
        beforeClose: function () {
            _bankDropdownHide();
            closed = true;
        },
        onReady: function (bodyEl, close, confirmBtn) {
            var root = bodyEl.querySelector(".split-editor");
            var list = root.querySelector(".split-lines");
            var left = root.querySelector(".split-editor-left");
            var restPicked = state.rest != null;
            var lastRest = null;

            function lineEls() { return Array.prototype.slice.call(list.querySelectorAll(".split-line")); }
            function categoryOf(el) { return el.querySelector(".split-line-category-id").value; }
            function restEl() {
                return lineEls().filter(function (el) { return el.querySelector(".split-line-rest-input").checked; })[0] || null;
            }

            // A bill's own figure, for a line whose amount nobody typed.
            function planned(el) {
                var c = byId[categoryOf(el)];
                if (!c || !c.bill || !c.forecast || c.forecast.amount == null) { return ""; }
                var cents = _splitCents(c.forecast.amount);
                return cents > 0 && cents < total ? (cents / 100).toFixed(2) : "";
            }

            // Which line takes the rest, until the person says: the allowance,
            // whose forecast is only an estimate, or the last line. Never one
            // whose amount was typed.
            function defaultRest() {
                if (restPicked && restEl()) { return; }
                var all = lineEls();
                var els = all.filter(function (el) { return !el.dataset.typed; });
                if (!els.length) { els = all; }
                var open = els.filter(function (el) {
                    var c = byId[categoryOf(el)];
                    return c && !c.bill;
                });
                var pick = open.length ? open[open.length - 1] : els[els.length - 1];
                if (pick) { pick.querySelector(".split-line-rest-input").checked = true; }
            }

            function refresh() {
                defaultRest();
                var rest = restEl();
                if (lastRest && lastRest !== rest && list.contains(lastRest)) {
                    var itsAmount = lastRest.querySelector(".split-line-amount");
                    if (restPicked) {
                        // The person moved it: that says who takes any
                        // difference from here on, and moves no money now.
                        if (itsAmount.value) { lastRest.dataset.typed = "1"; }
                    } else {
                        // It moved by itself as categories were chosen. The
                        // amount was only ever what was left, and left behind
                        // it would count as money spoken for.
                        itsAmount.value = planned(lastRest);
                    }
                }
                lastRest = rest;
                var spent = 0, complete = true, seen = {}, lines = [];
                lineEls().forEach(function (el) {
                    var amount = el.querySelector(".split-line-amount");
                    var isRest = el === rest;
                    amount.readOnly = isRest;
                    el.classList.toggle("split-line-is-rest", isRest);
                    if (!isRest) { spent += Math.max(0, _splitCents(amount.value)); }
                });
                lineEls().forEach(function (el) {
                    var amount = el.querySelector(".split-line-amount");
                    var note = el.querySelector(".split-line-note");
                    if (el === rest) {
                        var remaining = total - spent;
                        amount.value = remaining > 0 ? (remaining / 100).toFixed(2) : "";
                    }
                    var id = categoryOf(el), cents = _splitCents(amount.value), c = byId[id];
                    var text = "";
                    if (id && seen[id]) { text = "Already on another line."; complete = false; }
                    else if (c && c.settled) {
                        text = "Already paid: " + symbol + Number(c.settled.amount).toFixed(2) + " on " +
                            c.settled.date + ". This would count it twice.";
                    }
                    note.textContent = text;
                    note.classList.toggle("bucket-prompt-hidden", !text);
                    if (!id || cents <= 0) { complete = false; }
                    seen[id] = true;
                    lines.push({ category_id: id ? Number(id) : null, amount: cents > 0 ? cents / 100 : null });
                });
                var over = spent >= total;
                left.textContent = !over ? ""
                    : spent > total ? symbol + ((spent - total) / 100).toFixed(2) + " too much"
                    : "Nothing is left for the last line";
                left.classList.toggle("split-editor-over", over);
                state.lines = lines;
                state.rest = rest ? (categoryOf(rest) || null) : null;
                state.remember = root.querySelector(".split-editor-remember-input").checked;
                answer = complete && lines.length > 1 ? lines : null;
                confirmBtn.disabled = !answer;
                root.querySelector('[data-split="add"]').disabled = lines.length >= SPLIT_MAX_LINES;
            }

            function addLine(line) {
                var c = line.category_id == null ? null : byId[String(line.category_id)];
                var holder = document.createElement("div");
                holder.innerHTML = _splitLineHtml(key, line, symbol, c ? c.name : "");
                var el = holder.firstChild;
                if (line.amount != null) { el.dataset.typed = "1"; }
                list.appendChild(el);
                if (state.rest != null && line.category_id != null &&
                        String(state.rest) === String(line.category_id)) {
                    el.querySelector(".split-line-rest-input").checked = true;
                }
                return el;
            }

            _bankRowChoices[key] = {
                choices: (item.choices || []).slice(), symbol: symbol, entryType: item.entry_type,
                creditAccountId: item.credit_account_id, guessId: null, source: null, amount: item.amount,
                // A category made here would belong to a split not yet saved.
                noCreate: true,
                onPick: function (el, c) {
                    // A bill brings its own figure; the rest works itself out.
                    var amount = el.querySelector(".split-line-amount");
                    if (!el.dataset.typed && !amount.readOnly) { amount.value = planned(el); }
                    touched = true;
                    refresh();
                }
            };

            // Asked once, and only when the person's own data had nothing to
            // offer. What they have typed by the time it answers stands.
            var touched = false;
            ["input", "change"].forEach(function (name) {
                root.addEventListener(name, function (ev) {
                    if (!ev.target.classList.contains("split-editor-remember-input")) { touched = true; }
                });
            });
            function say(text) {
                var el = root.querySelector(".split-editor-status");
                el.textContent = text;
                el.classList.toggle("bucket-prompt-hidden", !text);
            }
            function askClaude() {
                if (!item.ask_claude || state.asked) { return; }
                state.asked = true;
                say("Asking Claude for a suggestion…");
                fetch("/api/bank/split/suggest", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ transaction_id: item.transaction_id })
                }).then(function (r) { return r.ok ? r.json() : null; })
                  .catch(function () { return null; })
                  .then(function (res) {
                    if (closed) { return; }
                    if (touched) { say(""); return; }
                    var lines = (res && res.lines) || [];
                    if (lines.length < 2) { say("No suggestion from Claude for this one."); return; }
                    _bankDropdownHide();
                    list.innerHTML = "";
                    lastRest = null;
                    state.rest = res.rest;
                    restPicked = true;
                    lines.forEach(addLine);
                    refresh();
                    say("Claude's suggestion. Check it before saving.");
                  });
            }

            (state.lines || []).forEach(addLine);
            while (lineEls().length < 2) { addLine({ category_id: null, amount: null }); }
            refresh();
            askClaude();

            root.addEventListener("input", function (ev) {
                var f = ev.target;
                if (f.classList.contains("split-line-category")) {
                    var el = f.closest(".split-line");
                    el.querySelector(".split-line-category-id").value = "";
                    showBankCategoryDropdown(el, f.value);
                }
                // A radio says input before it says change: without this the
                // default below would take the choice straight back.
                if (f.classList.contains("split-line-rest-input")) { restPicked = true; }
                if (f.classList.contains("split-line-amount")) {
                    f.closest(".split-line").dataset.typed = f.value ? "1" : "";
                }
                refresh();
            });
            root.addEventListener("change", function (ev) {
                refresh();
            });
            root.addEventListener("focusin", function (ev) {
                var f = ev.target;
                if (!f.classList.contains("split-line-category")) { return; }
                try { f.setSelectionRange(0, f.value.length); } catch (e) { /* not a text field */ }
                showBankCategoryDropdown(f.closest(".split-line"), "");
            });
            root.addEventListener("focusout", function (ev) {
                // Left with something that is not a category: the typed name
                // that spells one is that one, anything else is put back.
                var f = ev.target;
                if (!f.classList.contains("split-line-category")) { return; }
                setTimeout(function () {
                    var el = f.closest(".split-line");
                    if (!el || !document.body.contains(el)) { return; }
                    var hidden = el.querySelector(".split-line-category-id");
                    if (hidden.value) { return; }
                    var typed = f.value.trim().toLowerCase();
                    var hit = typed && (item.choices || []).filter(function (c) {
                        return String(c.name).toLowerCase() === typed; })[0];
                    if (hit) { hidden.value = String(hit.category_id); f.value = hit.name; refresh(); }
                }, 200);
            });
            root.addEventListener("keydown", function (ev) {
                if (ev.key === "Escape" && _bankDropdown) {
                    _bankDropdownHide();
                    ev.stopPropagation();
                } else if (ev.key === "Tab") {
                    _bankDropdownHide();
                } else if (ev.key === "Enter" && ev.target.classList.contains("split-line-category")) {
                    // The dialog takes Enter as its confirm button. In a
                    // category it means the first one found.
                    ev.preventDefault();
                    ev.stopPropagation();
                    var found = _bankDropdown && _bankDropdown.querySelector(".search-result");
                    if (found) { found.click(); } else { _bankDropdownHide(); }
                }
            });
            root.addEventListener("click", function (ev) {
                // A field already focused says nothing when pressed again.
                if (ev.target.classList.contains("split-line-category") && !_bankDropdown) {
                    showBankCategoryDropdown(ev.target.closest(".split-line"), "");
                }
                var btn = ev.target.closest("button[data-split]");
                if (!btn) { return; }
                var what = btn.getAttribute("data-split");
                touched = true;
                if (what === "add") {
                    // Not focused: its list would open over this button, and
                    // a second press would land on a category.
                    addLine({ category_id: null, amount: null });
                    refresh();
                } else if (what === "remove") {
                    var gone = btn.closest(".split-line");
                    if (lineEls().length <= 2) {
                        showToast("A split needs two lines or more.", "info");
                        return;
                    }
                    if (gone === restEl()) { restPicked = false; }
                    gone.remove();
                    refresh();
                } else if (what === "undo") {
                    unsplit = true;
                    close(true);
                }
            });
        }
    }).then(function (ok) {
        delete _bankRowChoices[key];
        if (!ok) { return false; }
        var lines = unsplit ? [{ category_id: Number(item.lines[0].category_id), amount: total / 100 }] : answer;
        if (!lines) { return false; }
        var payload = { transaction_id: item.transaction_id, lines: lines };
        if (!unsplit) {
            payload.rest = state.rest == null ? null : Number(state.rest);
            payload.remember = !!state.remember;
        }
        return fetch("/bank/split-transaction", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        }).then(function (r) { return r.json(); })
          .then(function (res) {
            if (!res || res.status !== "success") {
                showToast((res && res.message) || "Could not save that.", "error");
                return unsplit ? false : _splitEditorRound(item, symbol, state);
            }
            (res.changes || []).forEach(function (c) { bucketPromptChanges.push(c); });
            // Other entries now, so the daily view's buttons are asked again.
            window.bankSplitRows.forget();
            scheduleBucketRefresh();
            (res.drifts || []).forEach(function (d) { queueDriftPrompt(d); });
            if (res.remaining === 0 && typeof refreshNotificationBadge === "function") { refreshNotificationBadge(); }
            return true;
          })
          .catch(function () {
            // Nothing is known to have been saved: the lines stay to send again.
            showToast("Could not reach the server.", "error");
            return unsplit ? false : _splitEditorRound(item, symbol, state);
          });
    });
}

/* The split button on the daily view, and on a charge the one for who pays it
   back (paybacks.charge): on every entry the bank brought in, where a move
   button would be if the day were the person's. The page calls decorate()
   after each drawing; which entries those are is asked once and again after
   a split or a change to what comes back. */
window.bankSplitRows = (function () {
    var map = null, asking = null;
    var kinds = [["income-cell-input", "income"], ["expense-cell-input", "expense"], ["ca-cell-input", "c_expense"]];

    function load() {
        if (!asking) {
            asking = fetch("/api/bank/linked-entries", { headers: { "Accept": "application/json" }, cache: "no-store" })
                .then(function (r) { return r.ok ? r.json() : null; })
                .then(function (d) { map = (d && d.entries) || {}; asking = null; })
                .catch(function () { asking = null; });
        }
        return asking;
    }

    function draw() {
        if (!map) { return; }
        kinds.forEach(function (kind) {
            var known = map[kind[1]] || {};
            document.querySelectorAll("input." + kind[0]).forEach(function (input) {
                var row = input.closest(".dashboard-d-row");
                var hit = known[String(input.getAttribute("data-entry-id"))];
                if (!row || !hit || row.querySelector(".dashboard-d-split-btn")) { return; }
                var btn = document.createElement("button");
                btn.type = "button";
                btn.className = "dashboard-d-split-btn" + (hit.parts > 1 ? " dashboard-d-split-on" : "");
                btn.title = hit.parts > 1 ? "Part of a split bank charge" : "Split this bank charge";
                btn.setAttribute("aria-label", btn.title);
                btn.innerHTML = '<i class="fa-solid fa-scissors"></i>';
                btn.addEventListener("click", function (ev) {
                    ev.stopPropagation();
                    showSplitEditor(hit.transaction_id, window.bankSplitRows.symbol);
                });
                var box = document.createElement("span");
                box.className = "dashboard-d-bank-btns";
                box.appendChild(btn);
                if (kind[1] !== "income") {
                    var back = document.createElement("button");
                    back.type = "button";
                    back.className = "dashboard-d-split-btn" + (hit.back ? " dashboard-d-split-on" : "");
                    back.title = hit.back ? "Somebody pays part of this back" : "Set who pays part of this back";
                    back.setAttribute("aria-label", back.title);
                    back.innerHTML = '<i class="fa-solid fa-people-arrows"></i>';
                    back.addEventListener("click", function (ev) {
                        ev.stopPropagation();
                        paybacks.charge(kind[1], input.getAttribute("data-entry-id"), window.bankSplitRows.symbol);
                    });
                    box.appendChild(back);
                }
                row.insertBefore(box, row.firstChild);
            });
        });
    }

    return {
        symbol: "$",
        forget: function () { map = null; asking = null; },
        decorate: function () {
            if (map) { draw(); return; }
            load().then(draw);
        }
    };
})();

function fitBucketTitles(bodyEl) {
    // A long card-and-category name has to give way, not push the amount off
    // the row or widen the dialog. CSS cannot size text to its container, so
    // this steps the font down until it fits or hits a floor - below which
    // ellipsis takes over, because unreadably small is worse than truncated.
    var titles = bodyEl.querySelectorAll(".bucket-prompt-cat");
    Array.prototype.forEach.call(titles, function (el) {
        var size = 15;                 // matches .bucket-prompt-cat in the stylesheet
        el.style.fontSize = size + "px";
        // scrollWidth exceeds clientWidth only when the text is actually
        // overflowing its box, which is the whole test.
        while (el.scrollWidth > el.clientWidth && size > 11) {
            size -= 0.5;
            el.style.fontSize = size + "px";
        }
    });
}

function resolveAllBucketRows(bodyEl, action, close) {
    // Sequential, not parallel. Each answer rewrites the same Redis key for
    // this user, so firing them together would have the last write win and
    // quietly lose the others.
    var rows = Array.prototype.slice.call(bodyEl.querySelectorAll(".bucket-prompt-item"));
    if (!rows.length) { return; }
    var bulkRow = bodyEl.querySelector(".bucket-prompt-bulk");
    if (bulkRow) { bulkRow.classList.add("bucket-prompt-busy"); }

    // The full-page spinner from the first answer to the last: a long list
    // takes a while one row at a time, and nothing else on the page should
    // be touched until it has been answered (asked for on 2026-10-19).
    var loading = document.getElementById("loading-screen");
    // Over the dialog it answers for (.loading-screen-over-dialogs), which
    // sits far above the spinner's usual place.
    function spinner(on) {
        if (!loading) { return; }
        loading.classList.toggle("loading-screen-over-dialogs", on);
        loading.style.display = on ? "flex" : "none";
    }
    spinner(true);

    function next() {
        var row = rows.shift();
        if (!row) {
            spinner(false);
            close(true);
            return;
        }
        row.classList.add("bucket-prompt-busy");

        // A bank row: "Yes to all" confirms it with the category it shows.
        // No and Skip are answers about a forecast - whether it happened -
        // and this money has already moved, so those leave it alone.
        if (row.getAttribute("data-bank")) {
            if (action !== "came_through") {
                row.classList.remove("bucket-prompt-busy");
                next();
                return;
            }
            // And a row whose field was cleared and never resettled has no
            // answer to give; it stays for a per-row one.
            _bankRowCategoryOrCreate(row).then(function (chosen) {
                if (chosen == null) {
                    row.classList.remove("bucket-prompt-busy");
                    next();
                    return;
                }
                categoriseBankRow(row, chosen).then(function (ok) {
                    if (ok) { row.remove(); } else { row.classList.remove("bucket-prompt-busy"); }
                    next();
                });
            }).catch(function () {
                // Making its category failed: this row waits for a per-row
                // answer, and the rest carry on - the spinner must not stay up.
                row.classList.remove("bucket-prompt-busy");
                next();
            });
            return;
        }

        // "No to all" means the same as pressing No on each row, and a row
        // that does not offer No is an allowance whose period has ended -
        // there is no tomorrow to defer it to. Skip is what its buttons would
        // have done, so that is what it gets. Sending defer here would put
        // last week's untouched allowance onto tomorrow, which is precisely
        // what not offering the button was meant to prevent.
        var rowAction = (action === "defer" && row.getAttribute("data-no-defer"))
            ? "skip" : action;

        fetch("/api/buckets/resolve", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                entry_id: row.getAttribute("data-entry-id"),
                table: row.getAttribute("data-table"),
                action: rowAction
            })
        }).then(function (r) { return r.json(); })
          .then(function (res) {
            if (res && res.success) {
                if (res.change) {
                    bucketPromptChanges.push(res.change);
                    scheduleBucketRefresh();
                }
                if (res.drift) { queueDriftPrompt(res.drift); }
                row.remove();
            }
            else { row.classList.remove("bucket-prompt-busy"); }
            next();
          })
          .catch(function () {
            spinner(false);
            row.classList.remove("bucket-prompt-busy");
            if (bulkRow) { bulkRow.classList.remove("bucket-prompt-busy"); }
            showToast("Could not reach the server.", "error");
          });
    }
    next();
}

// The list the prompt opens with, kept from the last time it was fetched -
// the page's own load (runMoneyPrompts), syncMoneyLaunchers, the count read
// after the dialog closes, the pointer reaching the nav bar's bubble - so a
// click on the bubble opens it at once. It takes the better part of a second
// to build (every bank row comes with its categories), and waiting for it was
// the pause between the click and the dialog. Kept until this page writes
// something of its own (the change poller's adopt() drops it - a change made
// elsewhere reloads the page anyway), and never past BUCKET_PREFETCH_MS.
// Taken once: each opening after that starts from a fresh fetch or a fresh
// keep.
var BUCKET_PREFETCH_MS = 10 * 60 * 1000;
var _bucketPrefetch = null;   // {at, promise}
var _bucketKeptRound = 0;     // moves whenever the page writes (forgetBucketPending)

function keepBucketPending(data) {
    _bucketPrefetch = { at: Date.now(), promise: Promise.resolve(data) };
}

function fetchBucketPending() {
    var promise = fetch("/api/buckets/pending", { headers: { "Accept": "application/json" } })
        .then(function (r) { return r.ok ? r.json() : null; });
    // In flight, it is kept only when nothing is: a list already in hand
    // opens the dialog at once, where one on its way would make it wait.
    // Once it lands it replaces whatever is kept - unless the page wrote
    // something while it was out, which makes it suspect too.
    var round = _bucketKeptRound;
    if (!_bucketPrefetch) {
        _bucketPrefetch = { at: Date.now(), promise: promise.catch(function () { return null; }) };
    }
    promise.then(function (d) {
        if (d && d.success && round === _bucketKeptRound) { keepBucketPending(d); }
    }, function () {});
    return promise;
}

function prefetchBucketPending() {
    if (_bucketPrefetch && Date.now() - _bucketPrefetch.at < BUCKET_PREFETCH_MS) { return; }
    fetchBucketPending().catch(function () {});
}

function forgetBucketPending() {
    _bucketPrefetch = null;
    _bucketKeptRound++;
}

function _bucketPending() {
    var kept = _bucketPrefetch;
    _bucketPrefetch = null;
    if (kept && Date.now() - kept.at < BUCKET_PREFETCH_MS) {
        return kept.promise.then(function (d) { return d || fetchBucketPending(); });
    }
    return fetchBucketPending();
}

function showBucketPrompt(opts) {
    opts = opts || {};
    var round = _bucketKeptRound;
    return _bucketPending()
        .then(function (data) {
            if (data && data.success) {
                // How many wait beyond the rows shown - for counting what is
                // left when it closes without asking (openBucketPrompt).
                opts.beyond = Math.max(0, (data.total || 0) - (data.shown || 0));
                // And the list itself, with the write round it belongs to: a
                // dialog closed with nothing answered leaves it as true as it
                // was, to reopen with at once.
                opts.data = data;
                opts.round = round;
            }
            if (!data || !data.success || !data.total) {
                if (opts.announceEmpty) {
                    showToast("Nothing waiting to be confirmed.", "info");
                }
                return false;
            }

            var symbol = _bucketCurrency(data.currency_type);
            var html = "";
            // The bank's rows first: they are facts waiting for a name, and
            // the forecasts below are guesses waiting for a fact.
            var bankItems = data.bank_items || [];
            if (bankItems.length) {
                html += '<p class="bucket-prompt-section">From your bank</p>' +
                    bankItems.map(function (i) { return _bankItemHtml(i, symbol); }).join("");
                if (data.items.length) { html += '<p class="bucket-prompt-section">Forecasts</p>'; }
            }
            html += data.items.map(function (i) {
                return _bucketItemHtml(i, symbol);
            }).join("");

            // Never truncate in silence - if the backlog is longer than the
            // list shown, say so, or the remainder looks like it was handled.
            if (data.total > data.shown) {
                html += '<p class="bucket-prompt-more">' +
                    (data.total - data.shown) +
                    ' more waiting. Answer these and reopen to see the rest.</p>';
            }

            // One answer for every row. Below the list and separated, because
            // these act on all of them at once.
            html += '<div class="bucket-prompt-bulk">' +
                '<button type="button" class="bucket-prompt-btn bucket-prompt-yes" data-bulk="came_through">Yes to all</button>' +
                '<button type="button" class="bucket-prompt-btn" data-bulk="defer">No to all</button>' +
                '<button type="button" class="bucket-prompt-btn bucket-prompt-skip" data-bulk="skip">Skip all</button>' +
                '</div>';

            return showConfirmModal({
                title: "Did these come through?",
                modalClass: "bucket-prompt-modal",
                // It comes and goes the way every dialog does (2026-10-31):
                // out of the press that opened it and back into it, or from
                // and to its centre when it opens by itself - "Opening an
                // overlay" and "Closing an overlay" near the top of this file.
                // Forwarded, not swallowed. Leaving this out was why the
                // dialog vanished instead of shrinking into the corner: the
                // hook existed and nothing ever handed it to the helper.
                beforeClose: function () {
                    _bankDropdownHide();
                    if (bucketPromptCategoryCreated) {
                        // See bucketPromptCategoryCreated: the page cannot
                        // draw an entry in a category it does not hold.
                        window.location.reload();
                        return;
                    }
                    if (typeof opts.beforeClose === "function") {
                        return opts.beforeClose.apply(this, arguments);
                    }
                },
                message: "",
                bodyHtml: html,
                hideConfirm: true,
                // No footer button: the three bulk actions below the list are
                // the ways out, and the X and escape still work.
                hideCancel: true,
                onReady: function (bodyEl, close) {
                    // The bubble bounces away as the dialog opens. Run here
                    // rather than before the fetch, so the bubble survives
                    // until the dialog is genuinely ready to take over.
                    bounceBucketLauncherOut();
                    // After the rows exist, before anyone reads them.
                    fitBucketTitles(bodyEl);
                    // Back from making a recurring category for a row: that
                    // row shows the new category, ready to confirm.
                    if (_bucketPromptPreselect) {
                        var want = _bucketPromptPreselect;
                        _bucketPromptPreselect = null;
                        var wantedRow = null;
                        bodyEl.querySelectorAll(".bucket-prompt-bank").forEach(function (r) {
                            if (String(r.getAttribute("data-transaction-id")) === String(want.transaction_id)) { wantedRow = r; }
                        });
                        if (wantedRow) {
                            var choice = _bankRowInfo(wantedRow).choices.filter(function (c) {
                                return String(c.name).toLowerCase() === String(want.name || "").toLowerCase();
                            })[0];
                            var wInput = wantedRow.querySelector(".bucket-prompt-category-input");
                            var wHidden = wantedRow.querySelector(".bucket-prompt-category-id");
                            if (choice && wInput && wHidden) {
                                wInput.value = choice.name;
                                wHidden.value = String(choice.category_id);
                            } else if (want.pending && wInput && wHidden) {
                                // Not a category yet: the name the form was
                                // filled in for, made when the row is confirmed.
                                wInput.value = want.name;
                                wHidden.value = "";
                                wInput.dataset.createNew = "recurring";
                            }
                        }
                    }
                    // The body element is shared by every dialog and lives on
                    // between openings, so its handlers are wired once. What
                    // differs per opening - how to close - is kept on it, and
                    // the handlers read it from there. Wiring again on every
                    // opening stacked click handlers, and each reopening from
                    // the bubble posted every answer once more.
                    bodyEl.__bucketClose = close;
                    if (bodyEl.__bucketWired) { return; }
                    bodyEl.__bucketWired = true;
                    // Leaving the field closes it again, so an abandoned "Yes"
                    // does not sit there half-open.
                    //
                    // Capture, because blur does not bubble. And clicking the
                    // tick blurs the field first, so focus landing inside the
                    // same row is not a reason to close - otherwise the button
                    // would vanish from under the pointer before its click.
                    bodyEl.addEventListener("blur", function (ev) {
                        var field = ev.target;
                        if (!field || !field.classList ||
                            !field.classList.contains("bucket-prompt-input")) { return; }
                        var panel = field.closest(".bucket-prompt-amount-row");
                        if (!panel) { return; }
                        if (ev.relatedTarget && panel.contains(ev.relatedTarget)) { return; }
                        // Safari reports relatedTarget as null for button clicks,
                        // so confirm where focus actually landed a tick later.
                        setTimeout(function () {
                            if (!panel.contains(document.activeElement)) {
                                panel.classList.add("bucket-prompt-hidden");
                            }
                        }, 120);
                    }, true);

                    // The category field on a bank row. Typing searches and
                    // unsets the id until something is picked; focusing shows
                    // the whole list with the guess selected for typing over.
                    // The selection is made at once, and the mouseup that
                    // ends the click - which would collapse it to a caret -
                    // is swallowed that once. A select() deferred in a timer
                    // did this before, and re-focused the field to do it;
                    // with two fields each re-selecting, that was a loop.
                    bodyEl.addEventListener("input", function (ev) {
                        var f = ev.target;
                        if (!f || !f.classList || !f.classList.contains("bucket-prompt-category-input")) { return; }
                        var bankRow = f.closest(".bucket-prompt-item");
                        var hidden = bankRow && bankRow.querySelector(".bucket-prompt-category-id");
                        if (hidden) { hidden.value = ""; }
                        f.dataset.createNew = "";
                        if (bankRow) { showBankCategoryDropdown(bankRow, f.value); }
                    });
                    bodyEl.addEventListener("focusin", function (ev) {
                        var f = ev.target;
                        if (!f || !f.classList || !f.classList.contains("bucket-prompt-category-input")) { return; }
                        var bankRow = f.closest(".bucket-prompt-item");
                        try { f.setSelectionRange(0, f.value.length); } catch (e) { /* not a text field */ }
                        f.__keepSelection = true;
                        if (bankRow) { showBankCategoryDropdown(bankRow, ""); }
                    });
                    bodyEl.addEventListener("mouseup", function (ev) {
                        var f = ev.target;
                        if (!f || !f.__keepSelection) { return; }
                        f.__keepSelection = false;
                        ev.preventDefault();
                    });
                    bodyEl.addEventListener("keydown", function (ev) {
                        if (ev.key === "Escape" && _bankDropdown) {
                            _bankDropdownHide();
                            ev.stopPropagation();
                        }
                    });

                    bodyEl.addEventListener("click", function (ev) {
                        var bulk = ev.target.closest("button[data-bulk]");
                        if (bulk) {
                            // "Yes to all" takes each row at its forecast amount:
                            // correcting a figure is a per-row decision and there
                            // is nothing sensible to apply to all of them.
                            resolveAllBucketRows(bodyEl, bulk.getAttribute("data-bulk"), bodyEl.__bucketClose);
                            return;
                        }

                        var btn = ev.target.closest("button[data-action]");
                        if (!btn) { return; }
                        var row = btn.closest(".bucket-prompt-item");
                        if (!row) { return; }
                        var action = btn.getAttribute("data-action");

                        if (action === "categorise") {
                            _bankDropdownHide();
                            row.classList.add("bucket-prompt-busy");
                            _bankRowCategoryOrCreate(row).then(function (chosen) {
                                if (chosen == null) {
                                    showToast("Pick a category from the list first.", "error");
                                    return false;
                                }
                                return categoriseBankRow(row, chosen);
                            }).then(function (ok) {
                                row.classList.remove("bucket-prompt-busy");
                                if (!ok) { return; }
                                row.remove();
                                if (!bodyEl.querySelector(".bucket-prompt-item")) {
                                    bodyEl.__bucketClose(true);
                                }
                            });
                            return;
                        }

                        if (action === "split") {
                            _bankDropdownHide();
                            showSplitEditor(row.getAttribute("data-transaction-id"),
                                            _bankRowInfo(row).symbol).then(function (saved) {
                                if (!saved) { return; }
                                row.remove();
                                if (!bodyEl.querySelector(".bucket-prompt-item")) {
                                    bodyEl.__bucketClose(true);
                                }
                            });
                            return;
                        }

                        if (action === "payback") {
                            // The charge, or one part of a split one.
                            _bankDropdownHide();
                            var holder = btn.closest("[data-payback-entry]");
                            var sym = _bankRowInfo(row).symbol;
                            paybacks.charge(row.getAttribute("data-entry-type"),
                                            holder.getAttribute("data-payback-entry"), sym).then(function (lines) {
                                if (!lines) { return; }
                                var was = holder.querySelector(":scope > .bucket-prompt-paybacks");
                                if (was) { was.remove(); }
                                var now = _paidBackHtml([], lines, sym);
                                var before = holder.querySelector(":scope > .bucket-prompt-actions");
                                if (before) { before.insertAdjacentHTML("beforebegin", now); }
                                else { holder.insertAdjacentHTML("beforeend", now); }
                                btn.outerHTML = _paybackButton(lines.length);
                            });
                            return;
                        }

                        if (action === "open_amount") {
                            var panel = row.querySelector(".bucket-prompt-amount-row");
                            if (panel) {
                                panel.classList.remove("bucket-prompt-hidden");
                                var input = panel.querySelector("input");
                                // Pre-selected: the common case - the forecast
                                // was right - is a tap on the tick, and the rest
                                // is typing over it. Neither needs a step first.
                                if (input) { input.focus(); input.select(); }
                            }
                            return;
                        }

                        var payload = {
                            entry_id: row.getAttribute("data-entry-id"),
                            table: row.getAttribute("data-table"),
                            action: action
                        };
                        if (action === "came_through_amount") {
                            var field = row.querySelector(".bucket-prompt-input");
                            payload.amount = field ? field.value : null;
                        }

                        // Disable the row while it is in flight, so a double
                        // tap cannot resolve the same entry twice.
                        row.classList.add("bucket-prompt-busy");
                        fetch("/api/buckets/resolve", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify(payload)
                        }).then(function (r) { return r.json(); })
                          .then(function (res) {
                            row.classList.remove("bucket-prompt-busy");
                            if (!res || !res.success) {
                                showToast((res && res.error) || "Could not save that.", "error");
                                return;
                            }
                            if (res.change) {
                                bucketPromptChanges.push(res.change);
                                scheduleBucketRefresh();
                            }
                            if (res.drift) { queueDriftPrompt(res.drift); }
                            row.remove();
                            if (!bodyEl.querySelector(".bucket-prompt-item")) {
                                bodyEl.__bucketClose(true);
                            }
                          }).catch(function () {
                            row.classList.remove("bucket-prompt-busy");
                            showToast("Could not reach the server.", "error");
                          });
                    });
                }
            });
        })
        .catch(function () { return false; });
}

/* ---- the floating prompt ---------------------------------------------------

   Three states, one job:

     centred    on arrival, over a blurred page - unmissable, because the
                numbers are wrong until these are answered
     bubble     dismissed with work left: a corner icon carrying the count,
                so it nags quietly instead of blocking
     gone       everything answered

   The centred state is showConfirmModal, not a second modal - escape, the
   backdrop, focus and listener cleanup are all already solved there. The
   bubble is a launcher, not a dialog, so it is its own small element.
   -------------------------------------------------------------------------- */

// Once a visit. Re-opening centred on every page navigation would be
// intolerable - there would be no way to put it aside and go do something
// else - and a clock-based gap made it arrive unbidden in the middle of
// unrelated work. A visit is the unit that matches what somebody means by
// "not now": the nav keeps the count, one click away, and the next time they
// come back it asks again.
//
// sessionStorage, not localStorage: it has to forget when the tab does, or
// "the next visit" never comes.
var BUCKET_SEEN_KEY = "blankee_bucket_seen_this_visit";

function bucketSeenThisVisit() {
    try { return !!sessionStorage.getItem(BUCKET_SEEN_KEY); }
    catch (e) { return false; }   // private mode: ask, rather than never ask
}

function markBucketSeen() {
    try { sessionStorage.setItem(BUCKET_SEEN_KEY, "1"); } catch (e) {}
}

function bucketLauncher() {
    // Rendered by nav.html now, so this finds it rather than building it. The
    // click handler is attached here all the same - the markup carries no
    // behaviour, and binding once is what stops a second call stacking another
    // listener on the same button.
    var el = document.getElementById("bucket-launcher");
    if (!el) { return null; }
    if (!el.dataset.bound) {
        el.dataset.bound = "1";
        // The list is fetched as the pointer arrives, so the click has it.
        ["pointerenter", "focus", "touchstart"].forEach(function (name) {
            el.addEventListener(name, prefetchBucketPending, { passive: true });
        });
        el.addEventListener("click", function () {
            // A press while a prompt is already opening or open does nothing -
            // several presses used to start several openings.
            if (bucketPromptIsOpen()) { return; }
            // The bounce at once, the moment it is pressed - not after the
            // list has come back. The dialog grows out of the press, so out
            // of the bubble, as soon as the list is in hand (the bounce in
            // onReady finds the bubble already on its way).
            var count = el.querySelector(".bucket-launcher-count");
            var before = count ? count.textContent : "";
            bounceBucketLauncherOut();
            // Same chain as the page-load path. Clearing the last entry from
            // here has to lead to the balance too, or whether the prompt
            // follows would depend on how the dialog happened to be opened.
            openBucketPrompt().then(function (left) {
                if (left === 0) { return openBalanceStep(); }
            }, function () {
                // The list never came: the bubble comes back as it was.
                setBucketLauncher(parseInt(before, 10) || (before ? 99 : 0));
            });
        });
    }
    return el;
}

function setBucketLauncher(count) {
    var el = bucketLauncher();
    if (!el) { return; }
    if (!count) {
        // Everything answered: the launcher goes away entirely rather than
        // sitting there showing a zero.
        el.classList.add("bucket-prompt-hidden");
        return;
    }
    el.querySelector(".bucket-launcher-count").textContent = count > 99 ? "99+" : count;
    el.classList.remove("bucket-prompt-hidden");
}


function balanceLauncher() {
    var el = document.getElementById("balance-launcher");
    if (!el) { return null; }
    if (!el.dataset.bound) {
        el.dataset.bound = "1";
        el.addEventListener("click", function () {
            showAutoBalancePrompt().then(syncMoneyLaunchers);
        });
    }
    return el;
}

function setBalanceLauncher(show) {
    var el = balanceLauncher();
    if (!el) { return; }
    el.classList.toggle("bucket-prompt-hidden", !show);
}

/* Which of the two the nav is showing, and never both.

   They occupy the same slot because they are the same job at different
   stages: say what happened, then say what the bank says. Entries win while
   any are outstanding - balancing confirms whatever is left on the user's
   behalf, so offering it first asks a question it is about to answer itself.

   Called after anything that could change either count, which is why it reads
   both rather than trusting what the caller thought it knew. */
function syncMoneyLaunchers() {
    return fetchBucketPending()
        .then(function (d) {
            var left = (d && d.success) ? d.total : 0;
            setBucketLauncher(left);
            if (left) {
                setBalanceLauncher(false);
                return left;
            }
            return fetch("/api/autobalance/state",
                         { headers: { "Accept": "application/json" } })
                .then(function (r) { return r.ok ? r.json() : null; })
                .then(function (b) {
                    setBalanceLauncher(!!(b && b.success && b.pending));
                    return 0;
                })
                .catch(function () { return 0; });
        })
        .catch(function () { /* leave the nav as it was */ });
}

// Set by any answer that actually changed something. The page behind the
// prompt is showing figures those answers have just invalidated, so it has to
// be re-rendered - but only if something really did change, or closing the
// prompt untouched would pointlessly reload the page underneath it.
// What each answer did, as the server reported it, waiting to be shown. The
// page holds its own copy of these entries and has to reflect the outcome
// without reloading, so it needs the specifics: which entry, whether it is
// gone, and what its date, amount and is_bucket now are.
var bucketPromptChanges = [];
var bucketRefreshTimer = null;

function scheduleBucketRefresh(immediate) {
    // Show each answer as it lands, rather than banking them until the dialog
    // closes. Waiting made every answer look like it had done nothing: the page
    // behind the prompt went on showing the day the entry had just left.
    //
    // Debounced, because answering all of them fires these one after another
    // and each refresh is a round trip - without this, N answers cost N of them
    // and every result but the last is stale before it arrives. Closing the
    // dialog flushes whatever is still queued.
    if (bucketRefreshTimer) {
        clearTimeout(bucketRefreshTimer);
        bucketRefreshTimer = null;
    }

    var run = function () {
        bucketRefreshTimer = null;
        if (!bucketPromptChanges.length) { return; }
        // Drained, so a page that folds these into its own arrays cannot
        // apply the same change twice.
        var changes = bucketPromptChanges;
        bucketPromptChanges = [];
        refreshAfterBucketAnswers(changes);
    };

    if (immediate) { run(); } else { bucketRefreshTimer = setTimeout(run, 300); }
}

// How long the bubble takes to bounce and clear out. The dialog waits this
// long before it starts growing, so the two read as one handover rather than
// two things moving at once.
var BUCKET_BOUNCE_MS = 300;

var _quietReload = null;

function _reloadWhenQuiet() {
    // Not under an open dialog - the prompt's other rows, a question about a
    // changed bill, the balance that follows - and not before the answers
    // and the recalculation behind them have been sent and come back.
    if (_quietReload) { return; }
    _quietReload = setInterval(function () {
        if (_openConfirmModals.length || _bucketPromptOpen) { return; }
        if (bucketRefreshTimer || bucketPromptChanges.length) { return; }
        if (window.jQuery && window.jQuery.active) { return; }
        clearInterval(_quietReload);
        window.location.reload();
    }, 400);
}

function applyBucketChanges(changes, arrays) {
    /* Fold the server's answers into a page's own entry arrays.

       Shared because the mutation is identical everywhere - same entry shape,
       same three tables - while the redraw that follows is not. A page passes
       the arrays it actually holds; anything it does not hold is skipped.

       Every field comes from the server. Deriving them here would mean a second
       copy of the rules in bucket_confirmation.resolve, and the two would drift
       the first time one changed. */
    if (!changes || !changes.length || !arrays) { return 0; }
    // The week and 3-month pages hold a week's entries as one sum per
    // category, with no ids to find: a change there matches nothing, and an
    // added row would stand beside the sum it belongs in. They are drawn
    // again from the server instead, once nothing is in the way.
    var sums = changes.some(function (ch) {
        return (arrays[ch.table] || []).some(function (r) { return r.id == null; });
    });
    if (sums) {
        _reloadWhenQuiet();
        return 0;
    }
    var touched = 0;

    changes.forEach(function (ch) {
        var arr = arrays[ch.table];
        if (!arr) { return; }
        if (ch.added) {
            // A forecast put back after a bank row was moved elsewhere: a
            // row the page has never held, so it is appended rather than
            // patched. Same shape as the rows the templates bake in.
            arr.push({
                id: ch.entry_id, category_id: ch.category_id, date: ch.date, amount: ch.amount,
                is_bucket: ch.is_bucket, original_date: ch.original_date,
                original_amount: ch.original_amount == null ? ch.amount : ch.original_amount,
                processed: ch.processed, recurring_id: null
            });
            touched++;
            return;
        }
        if (!arr.length) { return; }
        for (var i = arr.length - 1; i >= 0; i--) {
            if (String(arr[i].id) !== String(ch.entry_id)) { continue; }
            if (ch.removed) {
                arr.splice(i, 1);
            } else {
                // ISO date strings, matching what the templates and
                // /get_dashboard_d_data already put in these arrays - the
                // renderers feed them straight to new Date().
                arr[i].date = ch.date;
                arr[i].amount = ch.amount;
                arr[i].is_bucket = ch.is_bucket;
                arr[i].original_date = ch.original_date;
                // A bank row confirmed into another category moves cells.
                if (ch.category_id != null) { arr[i].category_id = ch.category_id; }
                // Confirming an entry is what marks it paid now that nothing else
                // can. resolve() has always returned this; dropping it here meant
                // the week and month grids redrew from these arrays without the
                // checkmark until the next full reload.
                arr[i].processed = ch.processed;
            }
            touched++;
            break;
        }
    });
    return touched;
}

function _bucketSpinner(show) {
    // Guarded: the prompt appears on every page, and the spinner's container
    // comes from loading_modals.html, which not every page includes.
    // showDashboardSpinner reaches straight into it without checking.
    if (typeof showDashboardSpinner !== "function") { return; }
    if (!document.getElementById("dashboard-loading-spinner-container")) { return; }
    showDashboardSpinner(!!show);
}

/* ── Keeping a page's interest rows current ──────────────────────────────────
 *
 * Interest charges are written by the server, not by the user: recalculating a
 * card rewrites every projected charge on it for the rest of the forecast. A
 * page holds its own copy of c_expense_entries and has no way to hear about
 * that, so the rows sat stale until a reload.
 *
 * The array is patched in place - spliced and pushed, never reassigned -
 * because the daily dashboard declares it with const, and because the page's
 * render functions close over the array they were given rather than reading a
 * variable each time.
 *
 * Resolves to true when something was replaced, so a caller can skip a redraw
 * it does not need.
 */
window.refreshInterestEntries = function (entries) {
    if (!Array.isArray(entries)) { return Promise.resolve(false); }
    return fetch("/api/credit-interest-entries", { credentials: "same-origin" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
            if (!d || d.status !== "success") { return false; }
            var owned = {};
            (d.category_ids || []).forEach(function (id) { owned[String(id)] = true; });
            if (!Object.keys(owned).length) { return false; }

            var before = entries.length;
            for (var i = entries.length - 1; i >= 0; i--) {
                if (owned[String(entries[i].category_id)]) { entries.splice(i, 1); }
            }
            (d.entries || []).forEach(function (e) { entries.push(e); });
            return before !== entries.length || (d.entries || []).length > 0;
        })
        .catch(function () {
            // A stale row is better than a broken page: the next reload fixes
            // it, and nothing here is the user's own data.
            return false;
        });
};

function refreshAfterBucketAnswers(changes) {
    // Answering moves entries between days, changes amounts and removes rows,
    // so both the entry cells and the stored totals behind the prompt are now
    // wrong. Totals are stored rather than derived on render, so something has
    // to recalculate them server-side either way.
    //
    // Nothing here reloads the page. It used to, on the grounds that entries are
    // baked into each dashboard at render time - but every dashboard already
    // redraws itself in place after an edit, and saveDailyTotalsAndRemainders is
    // the entry point to that: on the daily view it re-fetches and re-renders,
    // on the calendars it regenerates them. Reloading threw all of that away and
    // made answering a question cost a page load.
    // The bottom-right spinner, the same one an added entry raises. Each page's
    // hook ends in a path that already calls showDashboardSpinner(false), so
    // raising it once here is balanced - the helper counts shows against hides.
    // A category created in the prompt is one the page's arrays do not hold;
    // the dialog reloads the page when it closes, and drawing before that
    // would only show the entry in the wrong place. Nothing to do here.
    if (bucketPromptCategoryCreated) { return; }

    _bucketSpinner(true);

    if (typeof window.blankeeBucketRefresh === "function") {
        // The page knows how to redraw itself and has said so. It gets the
        // changes because it holds arrays this file cannot reach: they are
        // declared with let/const at template scope, not hung off window.
        try {
            window.blankeeBucketRefresh(changes || []);
            return;
        } catch (e) { /* fall through to the recalculation below */ }
    }

    // No hook: this page does not show dated entries, or has not said it can
    // redraw them. Post the recalculation so the stored figures are right the
    // next time a dashboard is opened, and leave this page untouched.
    //
    // Deliberately not calling the page's own saveDailyTotalsAndRemainders as a
    // fallback. Most of them redraw in place, but bundles.html reloads inside it
    // and dashboard_summary.html's returns early unless one of its own edits set
    // a flag - so "call whatever the page has" quietly reloads on one page and
    // silently skips the recalculation on another. Pages that can redraw say so
    // by defining the hook.
    fetch("/save_totals_remainders_d", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}"
    }).catch(function () { /* the nightly recalculation will catch it */ })
      // Nothing on a page without a hook will lower it, so this does.
      .then(function () { _bucketSpinner(false); },
            function () { _bucketSpinner(false); });
}

function bounceBucketLauncherOut() {
    // The bubble acknowledges the click before handing over: a small swell,
    // then it clears the corner for the dialog. Returns how long to wait, so
    // the caller can time the handover off one number.
    var el = document.getElementById("bucket-launcher");
    if (!el || el.classList.contains("bucket-prompt-hidden")) { return 0; }

    var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) { el.classList.add("bucket-prompt-hidden"); return 0; }

    el.classList.add("bucket-launcher-bounce-out");
    setTimeout(function () {
        el.classList.remove("bucket-launcher-bounce-out");
        el.classList.add("bucket-prompt-hidden");
    }, BUCKET_BOUNCE_MS);
    return BUCKET_BOUNCE_MS;
}

function catchInBucketLauncher(remaining) {
    // The corner bubble pops in with what is left as the dialog closes.
    var launcher = bucketLauncher();
    setBucketLauncher(remaining);
    if (!launcher) { return; }
    launcher.classList.add("bucket-launcher-pop");
    setTimeout(function () {
        launcher.classList.remove("bucket-launcher-pop");
    }, 400);
}

// One prompt at a time. Several clicks on the bubble in a row used to start
// several openings at once - a bounce each, a fetch each once the kept list
// was spent, and dialogs opening over one another. _bucketPromptOpen is up
// from the moment one starts until its dialog has closed (not until the count
// after it has come back - the bubble can be pressed again at once), and
// _bucketPromptRound tells that count whether another prompt has opened since,
// in which case it leaves the bubble alone.
var _bucketPromptOpen = false;
var _bucketPromptRound = 0;

function bucketPromptIsOpen() {
    return _bucketPromptOpen;
}

function openBucketPrompt(opts) {
    opts = opts || {};
    // Already open or opening: nothing more to do. Resolved with null, which
    // callers read as "not mine to follow up".
    if (_bucketPromptOpen) { return Promise.resolve(null); }
    _bucketPromptOpen = true;
    var round = ++_bucketPromptRound;

    var prompt = {
        announceEmpty: !!opts.announceEmpty,
        // Runs while the dialog is still on screen. Counts what is left, and
        // if anything is, the corner bubble pops in with it as the dialog
        // closes - the shared close, back to where it was opened from.
        //
        // Counted here, not asked for: the rows still in the dialog (an
        // answered row is removed; one whose answer is on its way does not
        // count) and those beyond the list it showed. Asking the server first
        // held the dialog still for a round trip before it moved. The count
        // the server gives once it has closed, below, sets the bubble right
        // if the two differ - another device answering some meanwhile.
        beforeClose: function () {
            var modal = document.getElementById("generic-confirm-modal");
            var shown = modal ? modal.querySelectorAll(".bucket-prompt-item:not(.bucket-prompt-busy)").length : 0;
            var left = shown + (prompt.beyond || 0);
            if (left) { catchInBucketLauncher(left); }
            return null;
        }
    };

    return showBucketPrompt(prompt)
        .then(function () {
            _bucketPromptOpen = false;
            // Nothing written while it was open: what it showed is still what
            // waits, so the next press opens with it rather than waiting on
            // the count below.
            if (prompt.data && prompt.round === _bucketKeptRound) { keepBucketPending(prompt.data); }
            // However the dialog closed, ask what is left: answered rows are
            // gone, so this is what decides bubble-or-nothing - and the answer
            // is kept for the next opening.
            return fetchBucketPending()
                .then(function (d) {
                    var left = (d && d.success) ? d.total : 0;
                    // Another prompt has opened since: the bubble is its business.
                    if (round === _bucketPromptRound && !_bucketPromptOpen) {
                        setBucketLauncher(left);
                    }

                    // Flush anything the debounce is still holding. Answers
                    // already applied themselves as they landed; this catches
                    // the last one, which is usually what closed the dialog.
                    scheduleBucketRefresh(true);

                    // Reported so the caller can move on to the balance when
                    // this reaches nothing. Resolved from the server's count
                    // rather than from how many rows were answered: the dialog
                    // can be closed with some still outstanding, and it can be
                    // open on one device while another answers them.
                    return left;
                })
                .catch(function () { return 0; });
        }, function (err) {
            // The list never came: free the bubble for the next press.
            _bucketPromptOpen = false;
            throw err;
        });
}


/* ---- auto-balance ----------------------------------------------------------

   Asks what the bank actually says, and records the difference. Built on
   showConfirmModal like everything else - see CLAUDE.md 5a; a second modal
   implementation diverges on escape, focus and close behaviour within a week.

   The arithmetic is entirely server-side, in auto_balance.apply, because the
   order matters: outstanding entries are confirmed first, then the stored
   totals are recalculated, and only then is the balance measured. Working any
   of that out here would put a second copy of that order in the browser. */

function _abEscape(text) {
    var d = document.createElement("div");
    d.textContent = text == null ? "" : String(text);
    return d.innerHTML;
}

function _abCurrency(type) {
    return type === "EUR" ? "\u20ac" : type === "USD" ? "$" : (type || "$");
}

function _abBlock(id, label, shown, symbol) {
    // One reconciliation row: what the app thinks, and a field for what it
    // actually is. Pre-filled with the app's own figure, because the common case
    // is agreement and the rest is typing over it.
    return '<div class="autobalance-item">' +
             '<div class="autobalance-row">' +
               '<span class="autobalance-label">' + _abEscape(label) + '</span>' +
               '<span class="autobalance-figure">' + symbol +
                 (shown == null ? "\u2014" : shown.toFixed(2)) + '</span>' +
             '</div>' +
             '<div class="autobalance-input-wrap">' +
               '<span class="autobalance-symbol">' + symbol + '</span>' +
               '<input type="number" step="0.01" inputmode="decimal" ' +
                 'id="' + id + '" class="autobalance-input" ' +
                 'value="' + (shown == null ? "" : shown.toFixed(2)) + '">' +
             '</div>' +
           '</div>';
}

function showAutoBalancePrompt(opts) {
    opts = opts || {};
    var url = "/api/autobalance/state" + (opts.force ? "?force=1" : "");

    return fetch(url, { headers: { "Accept": "application/json" } })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
            if (!d || !d.success || !d.pending) {
                if (opts.force) { showToast("Nothing to balance right now.", "info"); }
                return false;
            }

            var symbol = _abCurrency(d.currency_type);
            var shown = d.app_balance == null ? null : Number(d.app_balance);
            var note = d.to_confirm
                ? '<p class="autobalance-note">' + d.to_confirm + " " +
                  (d.to_confirm === 1 ? "entry" : "entries") +
                  " waiting to be confirmed will be confirmed first.</p>"
                : "";

            // One block per thing being reconciled: cash, savings if there is a
            // figure for it, and each card. Nothing is netted across them - a
            // card balance is a debt and savings is not spendable cash - so each
            // gets its own "we think" and its own input. An account a bank feed
            // keeps current is not offered: the server leaves it out (cash
            // false, no savings figure, the card not listed), and when every
            // account is fed it says there is nothing pending at all.
            var body = '<div class="autobalance-body">';
            if (d.cash !== false) {
                body += _abBlock('autobalance-actual', 'Current account', shown, symbol);
            }

            if (d.savings_balance != null) {
                body += _abBlock('autobalance-savings', 'Savings',
                                 Number(d.savings_balance), symbol);
            }

            (d.cards || []).forEach(function (card) {
                body += _abBlock('autobalance-card-' + card.account_id,
                                 card.name || 'Card',
                                 card.balance == null ? null : Number(card.balance),
                                 symbol);
            });

            body += note + "</div>";

            return showConfirmModal({
                title: "Check your balance",
                message: "",
                bodyHtml: body,
                confirmText: "Balance",
                cancelText: "Not now",
                modalClass: "autobalance-modal",
                onReady: function (bodyEl) {
                    var input = bodyEl.querySelector("#autobalance-actual") ||
                                bodyEl.querySelector(".autobalance-input");
                    // Pre-filled with what the app thinks, because the common
                    // case is agreement and the rest is typing over it.
                    if (input) { input.focus(); input.select(); }
                }
            }).then(function (confirmed) {
                var input = document.getElementById("autobalance-actual");
                var typed = input ? input.value : null;

                if (!confirmed) {
                    // Left pending on purpose. This used to clear it, which
                    // put the question away until the next date on the
                    // cadence - so a balance nobody had got round to sat
                    // unreconciled with nothing on screen to say so.
                    //
                    // Now "not now" only closes the dialog. pending_date
                    // stands, the nav keeps the icon, and it asks again next
                    // visit; apply() is the only thing that clears it, which
                    // means the prompt goes away by being answered rather
                    // than by being waited out. /api/autobalance/skip still
                    // exists and still does what it says - nothing calls it.
                    return Promise.resolve(false);
                }
                if (d.cash === false) {
                    typed = null;
                } else if (typed === null || typed === "") {
                    showToast("Enter your current balance.", "error");
                    return false;
                }

                var savingsField = document.getElementById("autobalance-savings");
                var cards = {};
                (d.cards || []).forEach(function (card) {
                    var field = document.getElementById(
                        "autobalance-card-" + card.account_id);
                    // Only what the user actually filled in. An empty field is
                    // "I am not reconciling this one", not "it is zero".
                    if (field && field.value !== "") {
                        cards[card.account_id] = field.value;
                    }
                });

                return _abApply(typed,
                                savingsField && savingsField.value !== ""
                                    ? savingsField.value : null,
                                cards);
            });
        })
        .catch(function () { return false; });
}

function _abApply(balance, savings, cards) {
    _bucketSpinner(true);
    return fetch("/api/autobalance/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ balance: balance, savings: savings, cards: cards })
    })
        .then(function (r) { return r.json(); })
        .then(function (d) {
            if (!d || !d.success) {
                _bucketSpinner(false);
                showToast((d && d.error) || "Could not balance.", "error");
                return false;
            }

            var parts = [];
            if (d.confirmed) {
                parts.push("Confirmed " + d.confirmed + " " +
                           (d.confirmed === 1 ? "entry" : "entries") + ".");
            }
            if (d.entry_written) {
                // Where it actually went, not "Uncategorized" - that is only
                // the default now, and saying it regardless would be wrong for
                // anyone who chose somewhere else.
                parts.push("Recorded " + Math.abs(d.difference).toFixed(2) +
                           " " + d.direction + " in " +
                           (d.category_name || "Uncategorized") + ".");
            } else if (d.cash !== false) {
                parts.push("Your balance matches.");
            }
            if (d.savings && d.savings.entry_written) {
                parts.push("Savings adjusted by " +
                           d.savings.difference.toFixed(2) + ".");
            }
            var cardsFixed = (d.cards || []).filter(function (c) {
                return c.entry_written;
            }).length;
            if (cardsFixed) {
                parts.push("Adjusted " + cardsFixed +
                           (cardsFixed === 1 ? " card." : " cards."));
            }
            if (!parts.length) { parts.push("Everything matches."); }
            showToast(parts.join(" "), "success");

            // The confirmations and the correction between them can have moved
            // a lot of entries, so there is no useful per-row patch here - the
            // page's own refresh is the honest option.
            setBucketLauncher(d.remaining || 0);

            // The balance is done, so its icon goes now rather than on the
            // next sync. apply() has cleared pending_date server-side and
            // nothing may put it back but the cadence or the next set of
            // entries being cleared - so this is the state, not a guess at it.
            setBalanceLauncher(false);

            refreshAfterBucketAnswers([]);
            return true;
        })
        .catch(function () {
            _bucketSpinner(false);
            showToast("Could not reach the server.", "error");
            return false;
        });
}

/* Place an info bubble against the viewport, clamped to stay on screen.

   The bubble is position: fixed, so no ancestor can clip it - which is the
   whole point: these labels sit inside modals and panels that set overflow, and
   an absolutely positioned bubble was being cut in half by them.

   Below the icon when there is room, above when there is not, and the arrow is
   pointed at the icon rather than at the bubble's own centre, because a bubble
   clamped against the edge of the screen is no longer centred on it. */
var INFO_TIP_GAP = 8;

function positionInfoTip(tip) {
    var bubble = tip.querySelector(".info-tip-text");
    if (!bubble) { return; }

    // Measured while shown but transparent: a hidden element has no size.
    bubble.classList.add("info-tip-shown");
    bubble.classList.remove("info-tip-above", "info-tip-below");

    var icon = tip.getBoundingClientRect();
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var box = bubble.getBoundingClientRect();

    var left = icon.left + icon.width / 2 - box.width / 2;
    left = Math.max(INFO_TIP_GAP,
                    Math.min(left, vw - box.width - INFO_TIP_GAP));

    var below = icon.bottom + INFO_TIP_GAP;
    var above = icon.top - box.height - INFO_TIP_GAP;
    var placeBelow = (below + box.height + INFO_TIP_GAP) <= vh || above < INFO_TIP_GAP;

    bubble.style.left = Math.round(left) + "px";
    bubble.style.top = Math.round(placeBelow ? below : above) + "px";
    bubble.classList.add(placeBelow ? "info-tip-below" : "info-tip-above");
    bubble.style.setProperty("--tip-arrow",
        Math.round(icon.left + icon.width / 2 - left) + "px");
}

function hideInfoTip(tip) {
    var bubble = tip.querySelector(".info-tip-text");
    if (bubble) { bubble.classList.remove("info-tip-shown"); }
}

/* Delegated, because there are well over a hundred of these and binding four
   listeners to each would be the only expensive thing on the page.

   focus as well as hover: a touch screen has no hover, and tapping a focusable
   element focuses it. Scroll and resize dismiss rather than reposition - a fixed
   bubble would otherwise sit still while its icon moves away underneath it. */
["mouseenter", "focus"].forEach(function (evt) {
    document.addEventListener(evt, function (e) {
        var tip = e.target && e.target.closest ? e.target.closest(".info-tip") : null;
        if (tip) { positionInfoTip(tip); }
    }, true);
});

["mouseleave", "blur"].forEach(function (evt) {
    document.addEventListener(evt, function (e) {
        var tip = e.target && e.target.closest ? e.target.closest(".info-tip") : null;
        if (tip) { hideInfoTip(tip); }
    }, true);
});

window.addEventListener("scroll", function () {
    var open = document.querySelectorAll(".info-tip-text.info-tip-shown");
    Array.prototype.forEach.call(open, function (b) {
        b.classList.remove("info-tip-shown");
    });
}, true);


/* An info tip lives inside its option's <label>, which is what keeps it in the
   right place across five different modal layouts - but a label forwards clicks
   to the control it names, so tapping the icon on a toggle row would flip the
   toggle and tapping it on a checkbox would tick it. Swallowing the click here
   rather than on each icon: there are over a hundred of them.

   Capture phase, so it runs before the label acts. Focus is set explicitly
   because preventDefault stops the label handing focus on, and focus is what
   shows the bubble on a touch screen, which has no hover. */
document.addEventListener("click", function (e) {
    var tip = e.target && e.target.closest ? e.target.closest(".info-tip") : null;
    if (!tip) { return; }
    e.preventDefault();
    e.stopPropagation();
    try { tip.focus(); } catch (err) { /* focus is a nicety here */ }
}, true);


/* Which app this page belongs to.

   script.js is shared by every app, so anything in it that is about money has
   to ask. A page that says nothing is Blankee's - that is every existing
   template, and reading a missing attribute as the host keeps them exactly as
   they were. A sibling app declares itself with data-app on the body. */
function currentAppId() {
    try {
        return (document.body && document.body.dataset.app) || "blankee";
    } catch (e) {
        return "blankee";
    }
}

document.addEventListener("DOMContentLoaded", function () {
    try {
        if (typeof showConfirmModal !== "function") { return; }

        // Both of these are about money: one reconciles against a bank
        // balance, the other confirms forecast entries. Neither means anything
        // in a sibling app, and Loaf was showing both because it loads this
        // file for showToast and the shared modal.
        if (currentAppId() !== "blankee") { return; }

        // Entries first, the balance after them - the reverse of what this
        // used to do. Balancing confirms whatever is outstanding on the
        // user's behalf, so the old order was defensible: ask the one
        // question that settles both. But it meant the entries were answered
        // FOR somebody rather than BY them, silently, at the moment they were
        // thinking about a bank balance instead.
        //
        // Answered one at a time first, the balance prompt then opens with
        // nothing left to confirm, and the two stop overlapping at all.
        runMoneyPrompts();
    } catch (e) { /* never let this break a page */ }
});

/* The two money prompts, in order: entries, then the balance.

   Entries no longer wait for the evening notification. They became due at
   midnight in the user's own timezone and the server has been listing them
   since - /api/buckets/pending is bounded by the user's calendar date, not
   the server's - so the notification was only ever deciding when to SHOW what
   was already there. A day's entries now appear the day they arrive, and the
   notification goes back to being a reminder rather than a gate.

   `prompted` and `overdue` are still returned by that endpoint and are no
   longer read here. They are what the old gate was built from: today's
   entries hidden until 20:00, with anything already late shown in the nav so
   the count did not vanish at midnight and reappear in the evening. With
   nothing hidden there is no distinction left to draw. */
function runMoneyPrompts() {
    try {
        return fetchBucketPending()
            .then(function (d) {
                var total = (d && d.success) ? d.total : 0;

                // A dialog is already up: a link that opens one as the page
                // loads, like the payment plan notification's
                // ?payment_plan=. Both prompts use that same shared dialog,
                // and the balance path puts away whatever is open before
                // asking (_dialogSettled), so the plan appeared and vanished.
                // The prompts wait in the nav instead, and are not marked
                // seen, so the next page asks as usual.
                var shared = document.getElementById("generic-confirm-modal");
                if (shared && shared.classList.contains("modal--open")) {
                    if (!total) { return syncMoneyLaunchers(); }
                    setBucketLauncher(total);
                    setBalanceLauncher(false);
                    return null;
                }

                if (!total) {
                    // Nothing to confirm, so the balance has the slot - but
                    // only if one is already waiting. Raising here as well is
                    // what made a completed balance reappear on the very next
                    // page load: apply() had just cleared it, and simply
                    // arriving somewhere raised it again.
                    setBucketLauncher(0);
                    return showPendingBalance();
                }
                if (bucketSeenThisVisit()) {
                    // Put aside already. The count stays in the nav, one click
                    // away, and nothing takes over the screen again until the
                    // next visit.
                    setBucketLauncher(total);
                    setBalanceLauncher(false);
                    return null;
                }

                // The bubble is deliberately NOT revealed first. The opening
                // sequence grows the dialog out of the launcher, and
                // bounceBucketLauncherOut returns 0 when there is no launcher
                // on screen to bounce - which is how a prompt that opens by
                // itself skips the handover and simply appears.
                //
                // Showing the count before opening made every page load play
                // the launched-from-the-corner animation: the dialog painted
                // full size, snapped into a corner it had never come from,
                // waited for a bubble to finish bouncing, and grew back. The
                // count is set by openBucketPrompt when the dialog closes,
                // which is the point at which there is something to count.
                markBucketSeen();
                return openBucketPrompt().then(function (left) {
                    // A prompt was already open (null): it follows up itself.
                    if (left === null) { return null; }
                    // Cleared them all in one go: the balance follows
                    // immediately, which is the whole shape of this - one
                    // question after the other, not two at once.
                    if (!left) { return openBalanceStep(); }
                    setBalanceLauncher(false);
                    return null;
                });
            })
            .catch(function () { /* no prompt, no error */ });
    } catch (e) { /* never let this break a page */ }
}

/* The balance, asked for straight after the entries, and the nav left showing
   whether it is still owed.

   Clearing the last entry RAISES one rather than merely revealing one that
   the cadence had already raised. Having just said what did and did not
   happen, the bank's own figure is the next question, and waiting for a date
   to come round to ask it means asking when nothing is fresh.

   The raise is the server's to record, not this function's to assume: it
   answers whether anything is actually pending afterwards, which is false for
   a user who has the feature off or whose balances are all covered by a bank
   feed. Nothing is shown to them, and the nav stays empty.

   Beyond that, this decides nothing. "Not now" is a dialog that closed with
   pending_date standing, and the icon it leaves behind is that state made
   visible - apply() is still the only thing that clears it. */
/* Wait for the shared dialog to be off screen, then leave a beat.

   Both prompts are built into the one #generic-confirm-modal. showConfirmModal
   resolves the moment it drops modal--open, and the element itself stays in
   the document to be reused - so building the next dialog straight from that
   promise rewrites the title, the body and the box size inside a node that is
   still the one just closed. Nothing is ever hidden between them, and what
   you see is not one dialog replacing another but a single dialog flickering
   into a different shape.

   The wait is for the class, which is what actually decides display; the beat
   afterwards is what makes the handover legible. Capped, because a dialog
   that never closes must not mean a balance prompt that never opens. */
function _dialogSettled() {
    return new Promise(function (resolve) {
        var m = document.getElementById("generic-confirm-modal");
        if (!m) { setTimeout(resolve, 220); return; }

        // Put away deliberately rather than waited out. Dropping modal--open
        // is what closing does, and measuring the element afterwards it was
        // still painted - so waiting for it to disappear on its own meant
        // waiting while the old dialog sat frozen on screen, which is worse
        // than the swap it was meant to soften.
        //
        // Inline, because inline beats whatever left it visible, and cleared
        // again below: modal--open sets display through a class, and an inline
        // display:none left behind would stop the next dialog opening at all.
        m.classList.remove("modal--open");
        m.style.display = "none";
        setTimeout(function () {
            m.style.display = "";
            resolve();
        }, 220);
    });
}

/* Show a balance that is already waiting. Raises nothing.

   This is what an ordinary page load does. It must not create a balance,
   only reveal one - the cadence raises them on a schedule, and clearing the
   last entry raises one deliberately, and neither of those is "somebody
   opened a page". */
function showPendingBalance() {
    return _dialogSettled()
        .then(function () { return showAutoBalancePrompt(); })
        .then(function () { return syncMoneyLaunchers(); });
}

/* Ask for a balance because the last entry has just been dealt with, then
   show it.

   Only ever from the moment the count reaches zero BY BEING ANSWERED.
   Calling it whenever the count happened to be zero meant every page load
   with nothing to confirm raised a fresh one - so a balance completed a
   minute ago came straight back on the next page, and the icon never went
   away. Completing a balance clears pending_date; nothing may put it back
   except the cadence or the next set of entries being cleared. */
function openBalanceStep() {
    return fetch("/api/autobalance/raise", { method: "POST" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; })
        .then(function (d) {
            // A raise that could not happen is not a reason to skip the
            // prompt: one may already be pending from the cadence, and
            // showAutoBalancePrompt asks the server either way.
            if (d && d.success && !d.pending) {
                return syncMoneyLaunchers();
            }
            return showPendingBalance();
        });
}


// ═══════════════════════════════════════════════════════════════════════════
// Mobile Options (iOS app only)
// ═══════════════════════════════════════════════════════════════════════════
/* The iOS app loads whichever server the user pointed it at, and the address
   is stored in the app rather than here. That leaves the app with no visible
   way to change or forget a server once it is working, so the dropdown row
   rendered by nav.html opens the native sheet through the bridge the app
   injects.

   The row ships hidden. Nothing here is reachable in a browser, and a menu
   item that silently does nothing is worse than no menu item. */

function nativeAppBridge() {
    // Duck-typed rather than a version check: an older build of the app
    // injects window.nativeApp without openServerSettings, and should be
    // treated exactly like a browser.
    var app = window.nativeApp;
    return (app && typeof app.openServerSettings === "function") ? app : null;
}

function mobileOptionsLink() {
    var el = document.getElementById("mobile-options-link");
    if (!el) { return null; }
    if (!el.dataset.bound) {
        el.dataset.bound = "1";
        el.addEventListener("click", function (e) {
            e.preventDefault();
            openMobileOptions();
        });
    }
    return el;
}

function openMobileOptions() {
    // Straight to the app's own server screen, with nothing in between.
    // Tapping a row that exists only inside the app is already the decision,
    // and the native sheet carries its own cancel - a confirm step here would
    // only ask the same question twice.
    var app = nativeAppBridge();
    if (app) { app.openServerSettings(); }
}

document.addEventListener("DOMContentLoaded", function () {
    try {
        // Browsers leave the row hidden. The bridge is injected at document
        // start, so it is already there by the time this file has parsed.
        if (!nativeAppBridge()) { return; }
        var el = mobileOptionsLink();
        if (el) { el.classList.remove("mobile-options-hidden"); }
    } catch (e) { /* never let this break a page */ }
});

/* ── Smooth auto-scroll while dragging a sortable row ────────────────────────
 *
 * jQuery UI's own scrolling (scroll: true, scrollSpeed: 5) is what made this
 * jittery: it only runs inside _mouseDrag, so it advances one fixed 5px step
 * per mousemove event - nothing at all while the pointer is held still - and it
 * never tells the widget the page moved, so the dragged row slides out from
 * under the cursor until the next event drags it back.
 *
 * This is a requestAnimationFrame loop instead, so scrolling is paced by the
 * display and continues while the pointer is stationary, and the speed eases in
 * with the square of how far into the trigger zone the pointer is.
 *
 * Four things here are deliberate, and each is a way the first version of this
 * could have silently done nothing:
 *
 *   - The pointer is tracked in the capture phase. A drag has several
 *     listeners on document, and anything calling stopPropagation on mousemove
 *     would leave this reading a stale position for ever - which looks exactly
 *     like "it does not scroll".
 *   - It scrolls document.scrollingElement directly rather than calling
 *     window.scrollBy, and reads back what actually moved. html carries
 *     `overflow: hidden auto` here, so which element scrolls is worth being
 *     explicit about.
 *   - Sub-pixel steps are accumulated. Near the edge of the zone the speed is a
 *     fraction of a pixel per frame, and an engine that rounds scrollTop to an
 *     integer would throw all of it away and never move.
 *   - After each scroll it dispatches a mousemove at the pointer's real
 *     position. That is what keeps the helper under the cursor and the
 *     placeholder in the right slot - jQuery UI listens for it during a drag.
 *
 * Used by the sortables on dashboard, dashboard_3m and manage_categories, which
 * set scroll: false and call start/stop from their own handlers.
 */
window.sortableAutoScroll = (function () {
    // How deep the trigger zone reaches from each edge, and the speed at the
    // very edge of it. 10px per frame is ~600px/s at 60Hz: about two thirds of
    // a screen a second at full tilt, which is quick enough to get down a long
    // category list and slow enough to stop where you meant to.
    //
    // The easing below is squared, so this figure is only reached with the
    // pointer hard against the edge - most of the zone is a good deal gentler
    // than the number suggests.
    var ZONE = 90;
    var MAX_SPEED = 10;

    var dragging = false;
    var pointerX = 0;
    var pointerY = 0;
    var havePointer = false;
    var remainder = 0;
    var frame = null;

    // Which element actually moves the page.
    //
    // Not just document.scrollingElement: this app has had html and body both
    // able to scroll at once, and setting scrollTop on the one that is not the
    // real scroller does nothing while the other keeps the view - which reads
    // as the page refusing to scroll, or jumping when the two disagree. So the
    // candidates are tried in order and the first that actually has somewhere
    // to go is used, decided once per drag rather than every frame.
    var chosen = null;

    function pickScroller() {
        var candidates = [document.scrollingElement, document.documentElement, document.body];
        for (var i = 0; i < candidates.length; i++) {
            var el = candidates[i];
            if (el && el.scrollHeight > el.clientHeight + 1) { return el; }
        }
        return document.scrollingElement || document.documentElement;
    }

    function scroller() {
        if (!chosen) { chosen = pickScroller(); }
        return chosen;
    }

    // The navbar sticks to the top and the calendar nav sticks under it, so the
    // top of the window is not the top of what can be seen. Anything pinned
    // across the top counts, whatever it is pinned at.
    function topInset() {
        var inset = 0;
        var pinned = document.querySelectorAll('.nav-bar, .calendarnav');
        for (var i = 0; i < pinned.length; i++) {
            var rect = pinned[i].getBoundingClientRect();
            var style = window.getComputedStyle(pinned[i]);
            var stuck = (style.position === 'fixed' || style.position === 'sticky');
            if (stuck && rect.top <= rect.height && rect.bottom > inset) {
                inset = rect.bottom;
            }
        }
        return inset;
    }

    // Squared rather than linear: the first pixels into the zone barely move the
    // page, which is what stops it snatching as the pointer crosses in.
    function speedFor(depth) {
        var t = Math.min(1, Math.max(0, depth / ZONE));
        return t * t * MAX_SPEED;
    }

    function onPointer(event) {
        var point = (event.touches && event.touches.length) ? event.touches[0] : event;
        if (point && typeof point.clientY === 'number') {
            pointerX = point.clientX;
            pointerY = point.clientY;
            havePointer = true;
        }
    }

    function step() {
        if (!dragging) { frame = null; return; }
        frame = window.requestAnimationFrame(step);

        // Until the pointer has been seen once, there is nothing to measure
        // against and guessing would scroll in some arbitrary direction.
        if (!havePointer) { return; }

        var top = topInset();
        var height = window.innerHeight;
        var speed = 0;

        if (pointerY - top < ZONE) {
            speed = -speedFor(ZONE - (pointerY - top));
        } else if (height - pointerY < ZONE) {
            speed = speedFor(ZONE - (height - pointerY));
        }

        if (!speed) { remainder = 0; return; }

        // Carry the fraction: a tenth of a pixel per frame is still 6px a
        // second, and dropping it would make the shallow end of the zone dead.
        remainder += speed;
        var whole = remainder > 0 ? Math.floor(remainder) : Math.ceil(remainder);
        if (!whole) { return; }
        remainder -= whole;

        var el = scroller();
        var before = el.scrollTop;
        el.scrollTop = before + whole;
        if (el.scrollTop === before) {
            // Either the page is against its end, or the wrong element was
            // picked. Re-picking is cheap and self-correcting; at the end of the
            // document it simply picks the same one again and nothing moves.
            chosen = null;
            return;
        }

        document.dispatchEvent(new MouseEvent('mousemove', {
            bubbles: true,
            cancelable: true,
            clientX: pointerX,
            clientY: pointerY
        }));
    }

    function begin(event) {
        dragging = true;
        remainder = 0;
        chosen = null;
        if (event) {
            onPointer(event.originalEvent || event);
            // jQuery hands page coordinates even where client ones are missing.
            if (!havePointer && typeof event.pageY === 'number') {
                pointerX = event.pageX - window.scrollX;
                pointerY = event.pageY - window.scrollY;
                havePointer = true;
            }
        }
        // Capture phase, so nothing further down can hide the pointer from us.
        document.addEventListener('mousemove', onPointer, true);
        document.addEventListener('touchmove', onPointer, true);
        if (!frame) { frame = window.requestAnimationFrame(step); }
    }

    function end() {
        dragging = false;
        havePointer = false;
        remainder = 0;
        document.removeEventListener('mousemove', onPointer, true);
        document.removeEventListener('touchmove', onPointer, true);
        if (frame) {
            window.cancelAnimationFrame(frame);
            frame = null;
        }
    }

    // sortable's stop callback always fires, including on a cancelled drag - but
    // a loop that scrolls the page for ever is a bad enough failure that it is
    // worth a second way out. Releasing the pointer ends it whatever happened.
    document.addEventListener('mouseup', function () { if (dragging) { end(); } }, true);
    document.addEventListener('touchend', function () { if (dragging) { end(); } }, true);

    return { start: begin, stop: end };
})();

/* ── Search box for the recurring tables ─────────────────────────────────────
 *
 * The dashboards have one of these already, but theirs has to keep two tables
 * in step and so only filters on blur and Enter. These pages are a single
 * table, so this filters as you type, which is what a search box on a plain
 * list should do.
 *
 * It matches on the row's data-category-name, not on what the row prints. A
 * scheduled change - a raise, a price change - shows "from <date>" where the
 * name would be, because the name belongs to the chain rather than to that row.
 * Matching the printed text would drop those rows out from under the category
 * they belong to and leave a search result that lies about what is scheduled.
 *
 * Striping is taken over while a search is running. These tables stripe with
 * :nth-child, which counts every row whether it is displayed or not, so a
 * filtered list comes out with two of the same colour side by side wherever a
 * row was hidden. Clearing the box takes the classes off again and the
 * stylesheet resumes - its :nth-child rules carry :not([class*="zebra-"]), so
 * exactly one of the two ever applies to a row.
 */
/* ── Animating table rows in and out ─────────────────────────────────────────
 *
 * The table shrinks, and the content shrinks with it.
 *
 * A <tr> cannot be transitioned directly: display is not animatable, and a
 * row's height is decided by the table layout from the tallest cell in it -
 * and height on a cell is a minimum rather than a limit, so setting it to zero
 * does not shrink past the content. What works is giving each cell's content a
 * block wrapper and transitioning the wrapper's height, with the cell's
 * vertical padding and borders going to zero alongside it.
 *
 * Two things make the difference between that being a smooth shrink and a
 * guillotine:
 *
 *   The whole batch moves as one. Every row is wrapped, then every row is
 *   measured, then every start state is written, then ONE forced layout read
 *   for the lot, then every end state. Doing that per row means a forced
 *   synchronous layout per row - the browser recalculating the whole table
 *   once for each of them - which is exactly the stutter that makes an
 *   animation look cheap.
 *
 *   The content leaves with the row rather than being cut off by it. The
 *   wrapper fades as it shrinks, so the text goes with the edge that is
 *   closing over it instead of being sliced through.
 *
 * The wrapper is added for the animation and removed afterwards, so the markup
 * a page ships is the markup it keeps - the dashboard rows are built in
 * JavaScript and there is no single place a permanent wrapper could go.
 *
 * Rapid toggling: each row carries the id of the animation in charge, and a
 * callback that is no longer the current one does nothing. Without it, a hide
 * finishing after the user reopened the group hides rows that should be shown.
 */
window.rowReveal = (function () {

    // The profile dropdown's timing, which this is meant to match.
    var DURATION = 160;
    // Opening is kept separate from closing so the two can differ, and is
    // currently the same. It was run at 400ms for a while to tell a working
    // animation from none while this was being fixed; the stylesheet carries
    // the same number - see tr.row-animating.row-opening.
    var OPEN_DURATION = 160;
    var seq = 0;

    function reduced() {
        try {
            return window.matchMedia
                && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        } catch (e) {
            return false;
        }
    }

    function wrapperIn(cell) {
        for (var i = 0; i < cell.children.length; i++) {
            if (cell.children[i].classList
                    && cell.children[i].classList.contains('row-reveal-wrap')) {
                return cell.children[i];
            }
        }
        return null;
    }

    function wrap(row) {
        var wraps = [];
        for (var i = 0; i < row.cells.length; i++) {
            var cell = row.cells[i];
            var existing = wrapperIn(cell);
            if (existing) { wraps.push(existing); continue; }
            var box = document.createElement('div');
            box.className = 'row-reveal-wrap';
            while (cell.firstChild) { box.appendChild(cell.firstChild); }
            cell.appendChild(box);
            wraps.push(box);
        }
        return wraps;
    }

    function unwrap(row) {
        for (var i = 0; i < row.cells.length; i++) {
            var cell = row.cells[i];
            var box = wrapperIn(cell);
            if (!box) { continue; }
            // insertBefore(box.firstChild, box) each time round puts the
            // children back in their original order, which is the property that
            // would corrupt the table if it were wrong.
            while (box.firstChild) { cell.insertBefore(box.firstChild, box); }
            cell.removeChild(box);
        }
    }

    /* Turn transitions off on a row's cells and wrappers, or hand them back.

       Needed because `td` and `tr` carry `transition: all 0.2s ease` in the
       stylesheet, so there is no moment when a cell is not transitioning and
       no way to set a start value without animating to it. */
    function silence(row, wraps, off) {
        var value = off ? 'none' : '';
        for (var i = 0; i < row.cells.length; i++) {
            row.cells[i].style.transition = value;
        }
        (wraps || []).forEach(function (box) { box.style.transition = value; });
        row.style.transition = value;
    }

    /* Keep telling the page the layout is moving, every frame, until the
       rows have stopped.

       The dashboards' current-week outline is a set of absolutely positioned
       boxes measured from the cells they sit over, redrawn on resize. Told
       only at the start and the end, it stayed at its old size for the whole
       animation and then jumped - so it has to be redrawn as the rows move, or
       it does not move with them.

       One loop however many rows are animating: a group collapse calls in
       twice, once for each of the two tables, and both should not be driving
       their own. Later calls push the finishing line back instead. */
    var followUntil = 0;
    var following = false;

    function followAlong(ms) {
        followUntil = Math.max(followUntil, Date.now() + ms);
        if (following) { return; }
        following = true;
        (function tick() {
            window.dispatchEvent(new Event('resize'));
            if (Date.now() < followUntil) {
                window.requestAnimationFrame(tick);
            } else {
                following = false;
            }
        })();
    }

    function finish(row) {
        // Silenced again before the classes come off, because by now they are
        // very much on - the animation needed them. .row-opening holds the
        // cell's padding and borders at zero, so taking it off with
        // transitions live animated them back in on the `transition: all 0.2s`
        // the bare td carries: the row dropped to its content height and
        // climbed out again over the next fifth of a second, just after it had
        // already arrived. Off, remove, read so the settled state is computed,
        // then on again.
        unwrap(row);
        silence(row, null, true);
        row.classList.remove('row-animating', 'row-collapsing', 'row-opening');
        void row.offsetHeight;
        silence(row, null, false);
    }

    function run(rows, opening) {
        rows = Array.prototype.slice.call(rows || []);
        if (!rows.length) { return; }

        var mine = ++seq;
        rows.forEach(function (row) {
            row._revealSeq = mine;
            finish(row);                 // abandon anything already running
        });

        if (reduced()) {
            rows.forEach(function (row) {
                row.style.display = opening ? '' : 'none';
            });
            return;
        }

        if (opening) {
            rows.forEach(function (row) { row.style.display = ''; });
        }

        // 1. Wrap every row (writes).
        var plan = rows.map(function (row) {
            return { row: row, wraps: wrap(row), height: 0 };
        });

        // 2. Measure every row (reads). Separated from the writes above and
        //    below so the browser lays out once, not once per row.
        //
        //    The row's own height, not each wrapper's content height. They are
        //    not the same number: a cell holding an input measures shorter than
        //    the row it sits in, and one holding a long name measures taller.
        //    Animating each wrapper to its own content left the two tables at
        //    different heights all the way through - the names side above where
        //    it would end and the amounts side below - until finish() unwrapped
        //    them and both snapped to the truth. Aiming at the height the row
        //    actually settles at makes the last frame the right one.
        plan.forEach(function (item) {
            item.height = item.row.getBoundingClientRect().height;
        });

        // 3. Start state for every row (writes) - but not the transitions yet.
        //
        //    row-animating is what declares them, and it goes on afterwards on
        //    purpose. Opening puts row-opening's `height: 0` on a cell that is
        //    sitting at its 20px minimum, and with transitions already live
        //    that becomes an animation of its own, running down while the
        //    wrapper runs up. The row takes whichever is taller, so it started
        //    at full height, sank to where the two crossed, and climbed back:
        //    measured at 20 -> 10.3 at 120ms -> 20, which is the bounce.
        //
        //    Setting the value first and enabling transitions after makes that
        //    drop instant and unanimated, and leaves only the wrapper moving.
        plan.forEach(function (item) {
            // Silence the cell first. The stylesheet gives every td and tr
            // `transition: all 0.2s ease`, so a cell is always transitioning
            // something - and row-opening's `height: 0` lands on a cell still
            // sitting at its 20px minimum. That became an animation of its own
            // running down while the wrapper ran up, and the row takes
            // whichever is taller: 20 at the start, 10.3 where they crossed,
            // 20 at the end. That was the bounce, and no amount of reordering
            // helps while the transition is declared on the bare element.
            silence(item.row, item.wraps, true);
            item.wraps.forEach(function (box) {
                box.style.height = (opening ? 0 : item.height) + 'px';
            });
            item.row.classList.toggle('row-opening', opening);
            // Opening starts collapsed and ends open; closing the other way.
            item.row.classList.toggle('row-collapsing', opening);
        });

        // 4. One forced layout read for the whole batch. Without it the browser
        //    folds the start and end states together and shows the end at once.
        void document.body.offsetHeight;

        // 4b. Hand the transitions back, now that the start state is settled
        //     behind them, and read once more so they register against it.
        plan.forEach(function (item) {
            silence(item.row, item.wraps, false);
            item.row.classList.add('row-animating');
        });
        void document.body.offsetHeight;

        // 5. End state for every row (writes).
        //
        //    Straight after the read above rather than deferred to a later
        //    frame. A transition does start on an element that has only just
        //    come back from display:none, provided something forces the start
        //    state to be computed first - which step 4 does. Checked directly
        //    rather than assumed: a probe on a real row reports the wrapper's
        //    height transition running in both directions.
        plan.forEach(function (item) {
            item.wraps.forEach(function (box) {
                box.style.height = (opening ? item.height : 0) + 'px';
            });
            item.row.classList.toggle('row-collapsing', !opening);
        });

        followAlong((opening ? OPEN_DURATION : DURATION) + 30);

        window.setTimeout(function () {
            var settled = false;
            plan.forEach(function (item) {
                if (item.row._revealSeq !== mine) { return; }
                if (!opening) { item.row.style.display = 'none'; }
                finish(item.row);
                settled = true;
            });

            // Tell the page the rows have stopped moving. The dashboards draw
            // their current-week outline from element positions and redraw it
            // on resize, and the toggles ask for that immediately and again
            // 50ms later - neither of which is when the rows finish, so the
            // outline was measured against half-collapsed tables and left
            // there. One more, once everything has arrived.
            if (settled) { window.dispatchEvent(new Event('resize')); }
        }, (opening ? OPEN_DURATION : DURATION) + 30);
    }

    function show(rows) { run(rows, true); }
    function hide(rows) { run(rows, false); }

    /* One entry point for "these rows should now be visible or not", so a
       caller does not have to choose between the two. */
    function set(rows, visible) { run(rows, !!visible); }

    return { show: show, hide: hide, set: set };
})();



/* ── Collapsible category groups on the recurring pages ──────────────────────
 *
 * The rows arrive already ordered and already stamped with the group they
 * belong to, so a group is just "the rows sharing a data-group-key" - there is
 * no nesting to manage and no second source of truth about which category is in
 * which group.
 *
 * Collapsed state is remembered per page in localStorage, because the whole
 * point is navigating a long list: springing back open on every save would undo
 * the thing the user did to make the page manageable. It is a display
 * preference and it is per browser, which is what localStorage is for - and it
 * is read defensively, because a private window can throw on access rather than
 * simply return nothing.
 */
window.recurringGroups = (function () {

    function storeKey() {
        return 'recurring-collapsed:' + window.location.pathname;
    }

    function readCollapsed() {
        try {
            return JSON.parse(localStorage.getItem(storeKey()) || '[]') || [];
        } catch (e) {
            return [];
        }
    }

    function writeCollapsed(keys) {
        try {
            localStorage.setItem(storeKey(), JSON.stringify(keys));
        } catch (e) {
            /* The groups still collapse; they just will not be remembered.
               Not worth telling the user about. */
        }
    }

    function members(header) {
        var key = header.getAttribute('data-group-key');
        var out = [];
        var row = header.nextElementSibling;
        while (row && !row.classList.contains('recurring-group-header')) {
            if (row.getAttribute('data-group-key') === key) { out.push(row); }
            row = row.nextElementSibling;
        }
        return out;
    }

    function paint(header, collapsed, animate) {
        header.classList.toggle('is-collapsed', collapsed);
        var btn = header.querySelector('.recurring-group-toggle');
        if (btn) { btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true'); }
        var rows = members(header);
        rows.forEach(function (row) {
            // An attribute rather than a direct style, so this and the search
            // are not both writing row.style.display and undoing each other.
            if (collapsed) {
                row.setAttribute('data-collapsed', '1');
            } else {
                row.removeAttribute('data-collapsed');
            }
        });
        // animate is false on the first paint: rows arriving already collapsed
        // should simply be collapsed, not play a hide the user did not ask for.
        if (animate === false) {
            rows.forEach(function (row) { row.style.display = collapsed ? 'none' : ''; });
        } else {
            window.rowReveal.set(rows, !collapsed);
        }
    }

    function attach(root) {
        root = root || document;
        var headers = root.querySelectorAll('.recurring-group-header');
        if (!headers.length) { return; }
        var collapsed = readCollapsed();

        Array.prototype.forEach.call(headers, function (header) {
            var key = header.getAttribute('data-group-key');

            var label = header.querySelector('.recurring-group-count');
            if (label) {
                // Categories, not rows: a scheduled change is another row for
                // the same category, and counting those would report more
                // entries than the user has.
                var seen = {};
                members(header).forEach(function (row) {
                    var id = row.getAttribute('data-category-id');
                    if (id) { seen[id] = true; }
                });
                var n = Object.keys(seen).length;
                label.textContent = n === 1 ? '1 category' : n + ' categories';
            }

            paint(header, collapsed.indexOf(key) !== -1, false);

            header.addEventListener('click', function () {
                var now = readCollapsed();
                var at = now.indexOf(key);
                if (at === -1) { now.push(key); } else { now.splice(at, 1); }
                writeCollapsed(now);
                paint(header, at === -1);
                // Opening a group while a search is running would otherwise put
                // back the rows that did not match it. The search owns which
                // rows are visible; this just asks it to decide again.
                var tbody = header.parentNode;
                if (tbody && typeof tbody._recurringApply === 'function') {
                    tbody._recurringApply();
                }
            });
        });
    }

    return { attach: attach, members: members, paint: paint };
})();

// LANDING FROM A SEARCH ---------------------------------------------------
// A result in the nav bar's search (site_search.py) links to the page that
// shows it, and the page lands on it: ?find=<name> in a list, which is
// searched for the name where it can be and scrolled to; ?focus=<id> for a
// section, or notification:<id>. The day view has its own (?date=&find=).
// Taken out of the address once used, so a reload does not land again.
window.searchLanding = (function () {
    var params = new URLSearchParams(window.location.search);
    var done = false;

    // The box around what was looked for, with an arrow above and below. Laid
    // over the page rather than put on the thing itself: that may be a table
    // row, which can hold no arrows, or a row the page is about to draw again
    // - so it is asked for on every frame and followed. Gone after a few
    // seconds, or at the first press.
    var FRAME_MS = 5000;

    function frame(find) {
        var box = document.createElement('div');
        box.className = 'search-landing-frame';
        box.setAttribute('aria-hidden', 'true');
        box.innerHTML = '<i class="fa-solid fa-arrow-down search-landing-arrow search-landing-above"></i>' +
                        '<i class="fa-solid fa-arrow-up search-landing-arrow search-landing-below"></i>';
        box.hidden = true;
        document.body.appendChild(box);
        var until = Date.now() + FRAME_MS, going = false;

        function end() {
            if (going) { return; }
            going = true;
            document.removeEventListener('pointerdown', end, true);
            box.classList.add('search-landing-out');
            setTimeout(function () { box.remove(); }, 350);
        }
        function follow() {
            if (!box.isConnected) { return; }
            var el = find();
            var r = el ? el.getBoundingClientRect() : null;
            box.hidden = !r || !r.width || !r.height;
            if (!box.hidden) {
                box.style.setProperty('--x', r.left + 'px');
                box.style.setProperty('--y', r.top + 'px');
                box.style.setProperty('--w', r.width + 'px');
                box.style.setProperty('--h', r.height + 'px');
            }
            if (Date.now() > until) { end(); }
            requestAnimationFrame(follow);
        }
        document.addEventListener('pointerdown', end, true);
        requestAnimationFrame(follow);
    }

    // The page glides until the thing is in the middle of it, and for a few
    // seconds goes back to it if the page moves under it - a week drawn again,
    // a list still filling. Frame by frame rather than a smooth
    // scrollIntoView, which is dropped when the element it was going to is
    // replaced. The person's own scrolling ends it: that is theirs to win.
    var GLIDE_MS = 4500;

    function glide(find) {
        var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        var began = performance.now(), last = began, stopped = false;
        var kinds = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
        function stop() {
            stopped = true;
            kinds.forEach(function (k) { document.removeEventListener(k, stop, true); });
        }
        kinds.forEach(function (k) { document.addEventListener(k, stop, { capture: true, passive: true }); });

        // Whichever of the two scrolls on this page; the other ignores it.
        function move(by) {
            document.documentElement.scrollTop += by;
            if (document.body) { document.body.scrollTop += by; }
        }
        function step(now) {
            if (stopped) { return; }
            if (now - began > GLIDE_MS) { stop(); return; }
            var el = find();
            if (el) {
                var r = el.getBoundingClientRect();
                // Its middle to the middle of what the bars leave; its top to
                // theirs when it is taller than that.
                var top = 110, room = window.innerHeight - top;
                var to = r.height > room ? r.top - top - 20 : (r.top + r.height / 2) - (top + room / 2);
                if (still) {
                    if (Math.abs(to) > 2) { move(to); }
                } else if (Math.abs(to) >= 1) {
                    // Eases in over the first quarter second, and out on the
                    // way to it: each frame covers a share of what is left.
                    var share = (1 - Math.exp(-Math.min(now - last, 64) / 170)) * Math.min(1, (now - began) / 260);
                    var by = to * share;
                    if (Math.abs(by) < 1) { by = to > 0 ? 1 : -1; }
                    move(by);
                }
            }
            last = now;
            requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
    }

    function flash(el) {
        glide(function () { return el; });
        frame(function () { return el; });
    }

    window.addEventListener('load', function () {
        if (window.location.pathname === '/dashboard_d') { return; }
        var find = (params.get('find') || '').trim(), focus = params.get('focus') || '';
        if (!find && !focus) { return; }
        setTimeout(function () {
            var el = null;
            if (focus) {
                var note = /^notification:(\d+)$/.exec(focus);
                el = note ? document.querySelector('[data-notification-id="' + note[1] + '"]')
                          : document.getElementById(focus);
            } else if (!done) {
                var wanted = find.toLowerCase();
                var same = function (text) { return (text || '').trim().toLowerCase() === wanted; };
                el = Array.prototype.find.call(document.querySelectorAll('[data-name]'), function (n) {
                    return same(n.getAttribute('data-name')); });
                el = el || Array.prototype.find.call(document.querySelectorAll('.main-container td, .main-container .bundle-name'),
                    function (n) { return same(n.textContent); });
                el = el && (el.closest('tr') || el);
            }
            if (el) { flash(el); }
            ['find', 'focus', 'account', 'bundle'].forEach(function (k) { params.delete(k); });
            var rest = params.toString();
            history.replaceState(null, '', window.location.pathname + (rest ? '?' + rest : '') + window.location.hash);
        }, 350);
    });

    return {
        find: function () { return (params.get('find') || '').trim(); },
        account: function () { return params.get('account') || ''; },
        frame: frame,
        glide: glide,
        flash: function (el) {
            if (done) { return; }
            done = true;
            setTimeout(function () { flash(el); }, 350);
        }
    };
})();

window.recurringSearch = (function () {

    // Striped by category, not by row. A scheduled price change is a row of
    // its own under the category it changes, and striping it as a row gave it
    // the opposite colour from its parent - so it read as a separate category.
    // A change row takes the colour of the visible row above it (the parent,
    // or the change before it) and does not move the count on.
    function stripe(tbody, oddClass, evenClass) {
        var rows = tbody.querySelectorAll('tr');
        var index = 0;
        var last = null;
        for (var i = 0; i < rows.length; i++) {
            var row = rows[i];
            row.classList.remove(oddClass, evenClass);
            if (row.style.display === 'none') { continue; }
            // A group header is not one of the striped rows; counting it would
            // flip the colours of everything below it.
            if (row.classList.contains('recurring-group-header')) { continue; }
            if (row.classList.contains('recurring-raise-row') && last) {
                row.classList.add(last);
                continue;
            }
            last = index % 2 === 0 ? evenClass : oddClass;
            row.classList.add(last);
            index++;
        }
        return index;
    }

    // attach({input, tbody, clear, empty, odd, even}) for a recurring table.
    // Other lists of categories use it too, and say how theirs differ:
    //   header        the class of a group's header row (recurring-group-header)
    //   nameAttr      the attribute holding a row's name (data-category-name)
    //   nameSelector  where a row's name is, when it has no such attribute
    //   groupName     where a group header's name is (.recurring-group-name);
    //                 a search that matches a group's name shows the group
    //                 with everything in it
    //   onFilter      function(query) after each pass - Manage Categories
    //                 turns its drag sorting off while a search narrows it
    // Rows belong to the header above them; a recurring table also keys them
    // with data-group-key, and where both carry one it must match. With no
    // odd/even classes nothing is striped.
    function attach(opts) {
        var input = document.getElementById(opts.input);
        var tbody = document.querySelector(opts.tbody);
        if (!input || !tbody) { return; }

        var clear = opts.clear ? document.getElementById(opts.clear) : null;
        var empty = opts.empty ? document.getElementById(opts.empty) : null;
        var headerClass = opts.header || 'recurring-group-header';
        var groupNameSelector = opts.groupName || '.recurring-group-name';

        function groupMatches(header, query) {
            var el = header.querySelector(groupNameSelector);
            return !!el && el.textContent.trim().toLowerCase().indexOf(query) !== -1;
        }

        function nameOf(row) {
            var name = row.getAttribute(opts.nameAttr || 'data-category-name');
            if (name === null && opts.nameSelector) {
                var el = row.querySelector(opts.nameSelector);
                name = el ? el.textContent : '';
            }
            return (name || '').trim().toLowerCase();
        }

        function apply() {
            var query = input.value.trim().toLowerCase();
            var rows = tbody.querySelectorAll('tr');
            var shown = 0;
            // While searching, the stylesheet stops hiding collapsed rows
            // (tr[data-collapsed]); this pass decides each row itself.
            tbody.classList.toggle('is-searching', !!query);
            // Whether the group the rows below belong to matched by its own
            // name - then all of them stay, whatever they are called.
            var groupHit = false;
            for (var i = 0; i < rows.length; i++) {
                var row = rows[i];
                // Group headers are placed by the loop below, from whether
                // anything in the group survived the filter.
                if (row.classList.contains(headerClass)) {
                    groupHit = !!query && groupMatches(row, query);
                    if (groupHit) { shown++; }
                    continue;
                }
                var match = !query || groupHit || nameOf(row).indexOf(query) !== -1;
                // A collapsed group hides its rows, but only while nothing is
                // being searched for - a match the user asked to see must not
                // stay hidden because of a group they closed earlier.
                var collapsedAway = !query && row.hasAttribute('data-collapsed');
                row.style.display = (match && !collapsedAway) ? '' : 'none';
                if (match) { shown++; }
            }

            // A header with nothing left under it goes too, rather than sitting
            // over a gap - unless it is collapsed and unsearched, which is the
            // one case where showing no members is the point and the header has
            // to stay for the group to be opened again.
            var headers = tbody.querySelectorAll('.' + headerClass);
            for (var h = 0; h < headers.length; h++) {
                var key = headers[h].getAttribute('data-group-key');
                var visible = 0;
                var member = headers[h].nextElementSibling;
                while (member && !member.classList.contains(headerClass)) {
                    var memberKey = member.getAttribute('data-group-key');
                    if ((key === null || memberKey === null || memberKey === key)
                            && member.style.display !== 'none') { visible++; }
                    member = member.nextElementSibling;
                }
                headers[h].style.display =
                    (visible || (query && groupMatches(headers[h], query))
                        || (!query && headers[h].classList.contains('is-collapsed')))
                        ? '' : 'none';
            }

            // Always striped here, searched or not: the stylesheet's
            // :nth-child striping (left as the no-script fallback) counts rows,
            // and it is categories that have to alternate - see stripe().
            if (opts.odd && opts.even) { stripe(tbody, opts.odd, opts.even); }

            if (empty) {
                var none = !!query && shown === 0;
                empty.hidden = !none;
                empty.style.display = none ? '' : 'none';
            }
            // The clear button shows while there is something to clear, as on
            // the dashboards (.clear-filter-btn ships hidden).
            if (clear) { clear.style.display = query ? 'inline-flex' : 'none'; }
            if (typeof opts.onFilter === 'function') { opts.onFilter(query); }
        }

        // So the group toggle can ask the search to decide again after it
        // changes which rows are collapsed.
        tbody._recurringApply = apply;

        input.addEventListener('input', apply);
        if (clear) {
            clear.addEventListener('click', function () {
                input.value = '';
                apply();
                input.focus();
            });
        }

        // Up front too, for the striping: nothing is filtered yet, but a
        // category and its price changes have to share a colour from the start.
        apply();

        // ?find=<name>, from the nav bar's search or a toast's Show: the list
        // that holds it is searched for it, and scrolled to it. A page with a
        // list for each card says which with ?account=.
        var wanted = searchLanding.find().toLowerCase();
        var account = searchLanding.account();
        if (wanted && (!account || opts.input.slice(-account.length - 1) === '-' + account)) {
            var hit = Array.prototype.find.call(tbody.querySelectorAll('tr'), function (row) {
                if (row.classList.contains(headerClass)) {
                    var el = row.querySelector(groupNameSelector);
                    return !!el && el.textContent.trim().toLowerCase() === wanted;
                }
                return nameOf(row) === wanted;
            });
            if (hit) {
                input.value = searchLanding.find();
                apply();
                searchLanding.flash(hit);
            }
        }
    }

    return { attach: attach };
})();

// ═══════════════════════════════════════════════════════════════
// RECURRING FORM HELPERS
// ═══════════════════════════════════════════════════════════════
// Shared by every form that sets up a recurring entry - the add modals in
// recurring_modal.html, the three recurring pages, and the convert-to-
// recurring modal (convert_recurring.js). They used to be pasted into each of
// those, four identical copies (2026-10-11); one copy here now.
function getTodayDateString() {
    var today = new Date();
    var year = today.getFullYear();
    var month = (today.getMonth() + 1).toString().padStart(2, '0'); // Months are zero-based
    var day = today.getDate().toString().padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function getFiveYearsFromNowEndDateString() {
    var today = new Date();
    var year = today.getFullYear() + 3;
    return `${year}-12-31`;
}

function createMonthlyDaySelect(nameAttr, selectedValue = null) {
    // Create a container div to hold the select and the minus button
    const containerDiv = document.createElement('div');
    containerDiv.className = 'monthly-day-select-container';

    // Create the select element
    const select = document.createElement('select');
    select.name = nameAttr;
    select.className = 'monthly-day-select';

    // Add options to the select
    for (let i = 1; i <= 31; i++) {
        const option = document.createElement('option');
        option.value = i.toString();
        option.text = i.toString();
        if (selectedValue && selectedValue == i.toString()) {
            option.selected = true;
        }
        select.appendChild(option);
    }

    // Add the "Last Day" option
    const lastDayOption = document.createElement('option');
    lastDayOption.value = 'Last Day';
    lastDayOption.text = 'Last Day';
    if (selectedValue && selectedValue == 'Last Day') {
        lastDayOption.selected = true;
    }
    select.appendChild(lastDayOption);

    // Append the select to the container div
    containerDiv.appendChild(select);

    // Create the minus button
    const minusButton = document.createElement('button');
    minusButton.type = 'button';
    minusButton.className = 'remove-day-btn';
    minusButton.textContent = '-';

    // Add event listener to the minus button
    minusButton.addEventListener('click', function() {
        // Remove the container div, but ensure at least one remains
        const container = containerDiv.parentNode;
        const totalSelects = container.querySelectorAll('.monthly-day-select-container').length;
        if (totalSelects > 1) {
            container.removeChild(containerDiv);
        } else {
            showToast('At least one day must be selected.', 'warning');
        }
    });

    // Append the minus button to the container div
    containerDiv.appendChild(minusButton);

    return containerDiv;
}

function setGreyedOut(selector, greyed) {
    $(selector).css('opacity', greyed ? 0.5 : 1);
}

function validateDateRange(startDate, endDate, noEndDateChecked) {
    const currentYear = new Date().getFullYear();

    // Set the allowed range
    const minStartDate = new Date(currentYear - 1, 0, 1); // January 1st of the previous year
    const maxEndDate = new Date(currentYear + 3, 11, 31); // December 31st, 3 years from now

    const start = new Date(startDate);

    if (start < minStartDate) {
        showToast(`Start date cannot be earlier than January 1, ${currentYear - 1}`, 'warning');
        return false;
    }

    if (!noEndDateChecked) {
        const end = new Date(endDate);

        if (end > maxEndDate) {
            showToast(`End date cannot be later than December 31, ${currentYear + 3}`, 'warning');
            return false;
        }

        if (start > end) {
            showToast("End date cannot be earlier than the start date.", 'warning');
            return false;
        }
    }

    return true;
}

function calculateEndDateFromOccurrences(startDate, interval, unit, occurrences, selectedWeekdays = [], selectedMonthlyDays = [], yearlyDay = null, yearlyMonth = null) {
    if (!startDate || !interval || !unit || !occurrences) return '';
    interval = parseInt(interval, 10);
    occurrences = parseInt(occurrences, 10);
    if (isNaN(interval) || isNaN(occurrences) || occurrences < 1) return '';
    let date = new Date(startDate);

    // --- Weekly with selected weekdays ---
    if (unit === 'weeks' && selectedWeekdays.length > 0) {
        const weekdayMap = {
            sunday: 0, monday: 1, tuesday: 2, wednesday: 3,
            thursday: 4, friday: 5, saturday: 6
        };
        const weekdayNums = selectedWeekdays.map(w => weekdayMap[w.toLowerCase()]).sort((a, b) => a - b);

        let occurrencesLeft = occurrences;
        let current = new Date(date);
        let foundDates = [];

        while (occurrencesLeft > 0) {
            for (let i = 0; i < weekdayNums.length && occurrencesLeft > 0; i++) {
                let next = new Date(current);
                let dayDiff = (weekdayNums[i] - next.getDay() + 7) % 7;
                next.setDate(next.getDate() + (dayDiff === 0 && foundDates.length === 0 && next >= date ? 0 : dayDiff));
                if (next > date || (dayDiff === 0 && foundDates.length === 0 && next >= date)) {
                    foundDates.push(new Date(next));
                    occurrencesLeft--;
                }
            }
            current.setDate(current.getDate() + 7 * interval);
        }
        const last = foundDates[foundDates.length - 1];
        return formatDateUTC(last);
    }

    // --- Monthly with selected days ---
    if (unit === 'months' && selectedMonthlyDays.length > 0) {
        let occurrencesLeft = occurrences;
        let foundDates = [];
        let current = new Date(date);
        let monthlyDays = selectedMonthlyDays.map(d => d === 'Last Day' ? 32 : parseInt(d, 10)).sort((a, b) => a - b);

        // Start from the month of the start date
        while (occurrencesLeft > 0) {
            let year = current.getFullYear();
            let month = current.getMonth();
            let daysInMonth = new Date(year, month + 1, 0).getDate();

            // For each selected day in this month, in order
            for (let i = 0; i < monthlyDays.length && occurrencesLeft > 0; i++) {
                let day = monthlyDays[i];
                let actualDay = (day === 32) ? daysInMonth : Math.min(day, daysInMonth);
                let next = new Date(Date.UTC(year, month, actualDay)); // Use UTC

                // Only count if it's after the start date, or it's the first occurrence and >= start date
                if (
                    (foundDates.length === 0 && next >= date) ||
                    (foundDates.length > 0 && next > foundDates[foundDates.length - 1])
                ) {
                    foundDates.push(next);
                    occurrencesLeft--;
                    if (occurrencesLeft === 0) break;
                }
            }
            // Move to next month
            current.setUTCMonth(current.getUTCMonth() + 1);
            current.setUTCDate(1); // Avoid overflow
        }
        const last = foundDates[foundDates.length - 1];
        return formatDateUTC(last);
    }

    // --- Yearly with specific month and day ---
    if (unit === 'years' && yearlyDay && yearlyMonth) {
        let occurrencesLeft = occurrences;
        let current = new Date(date);
        let foundDates = [];
        yearlyDay = parseInt(yearlyDay, 10);
        yearlyMonth = parseInt(yearlyMonth, 10) - 1; // JS months are 0-based

        while (occurrencesLeft > 0) {
            let year = current.getFullYear();
            let daysInMonth = new Date(year, yearlyMonth + 1, 0).getDate();
            let actualDay = Math.min(yearlyDay, daysInMonth);
            let next = new Date(year, yearlyMonth, actualDay);
            if (next > date || (foundDates.length === 0 && next >= date)) {
                foundDates.push(new Date(next));
                occurrencesLeft--;
            }
            // Move to next interval year
            current.setFullYear(current.getFullYear() + interval);
        }
        const last = foundDates[foundDates.length - 1];
        return formatDateUTC(last);
    }

    // --- Default for simple day/week/month/year cadence ---
    if (unit === 'days') date.setDate(date.getDate() + interval * (occurrences - 1));
    else if (unit === 'weeks') date.setDate(date.getDate() + interval * 7 * (occurrences - 1));
    else if (unit === 'months') date.setMonth(date.getMonth() + interval * (occurrences - 1));
    else if (unit === 'years') date.setFullYear(date.getFullYear() + interval * (occurrences - 1));
    return formatDateUTC(date);
}

// ═══════════════════════════════════════════════════════════════
// THE SYMBOL LEGEND (2026-11-10)
// ═══════════════════════════════════════════════════════════════
// What the symbols on a page mean, from the "?" at the bottom right of the
// side menu, above the footer's line. A page names its legend in page_legend (the calendars',
// _symbol_legend.html; the recurring pages', Categories' and Credit
// Accounts' own) and nav.html draws the button and the legend's <template>.
// A button names that <template> in data-legend and the dialog's title in
// data-legend-title; this only puts it in the shared dialog.
document.addEventListener('click', function (event) {
    var button = event.target.closest && event.target.closest('[data-legend]');
    if (!button) { return; }
    event.preventDefault();
    var legend = document.getElementById(button.getAttribute('data-legend'));
    if (!legend) { return; }
    showConfirmModal({
        title: button.getAttribute('data-legend-title') || 'What the symbols mean',
        message: '',
        bodyHtml: legend.innerHTML,
        confirmText: 'Got it',
        hideCancel: true
    });
});

// ═══════════════════════════════════════════════════════════════
// THE PAGE TURNING (2026-10-31)
// ═══════════════════════════════════════════════════════════════
// Moving a dashboard to the next or previous week, month, quarter or year
// slid the new content in while the old one simply vanished. Now the old one
// goes too. pageTurn runs the page's redraw inside a view transition: the
// browser takes a picture of the page as it stands, the redraw happens
// underneath, and the picture slides away while the live new page slides in
// from the other side - together, at the same speed, neither fading (asked
// for on 2026-10-31). The picture is the browser's own, taken on the
// graphics card, so a turn costs the same on the thousandth click as on the
// first. The motion itself is in style.css ("THE PAGE TURNING").
//
// direction is the way the OLD page leaves: 'left' for next, 'right' for
// previous, 'up' and 'down' for Day view's scroll into the next or last
// week, and 'today' - shrinking away - for the Today button (pageTurnToday). update is the page's redraw; when it returns a promise (a fetch),
// the old picture stays until the new page has drawn - up to
// PAGE_TURN_WAIT_MS, after which the new page slides in as far as it got.
// Return it whenever the page has work left to do: the new page slides in
// live, but heavy work landing during the slide costs a long frame, and
// Chrome then shows the slide a frame back from where it had got to - a
// visible jump back and in again when it lands as the slide ends
// (2026-11-09, Week and Month filling their totals).
//
// A swipe hands over mid-drag (pageTurnCarriesSwipe): the old page's picture
// carries on from where the finger let go and the new page follows edge to
// edge - --page-turn-from in style.css. A browser without view transitions
// gets the slide-in alone - the old behaviour, which its swipe still flings
// the page off for by hand.
//
// Returns a promise that settles once the new page has drawn and the browser
// is painting again, for a caller with something to do on the new page -
// the arrow keys focusing the cell they arrive at. Focusing on a guessed
// delay instead landed mid-turn, while the browser holds the old picture and
// paints nothing, and left that cell's dark editing fill stuck behind.
//
// The same 0.3s is in style.css, on every .slide-* class and the turn's own
// animations - change them together. (0.2s was tried on 2026-10-31: no
// quicker to the eye, and it glitched.)
var PAGE_TURN_MS = 300;
var PAGE_TURN_WAIT_MS = 1500;
var PAGE_TURN_SLIDE_IN = { left: 'slide-left', right: 'slide-right', up: 'slide-up', down: 'slide-down',
                          today: 'slide-today' };
var pageTurnCurrent = null;
var pageTurnSlideUntil = 0;

// True from the moment a turn starts until the new page has settled where it
// belongs. The arrow keys use it: a press during the slide belongs to no
// page yet, and acting on it started the person two or three cells into the
// month they turned to.
// ── Turning with the finger ─────────────────────────────────────────────────
//
// A swipe held and moved slowly shows the next page coming in under the
// finger, the old one going with it (2026-10-31). The moment a sideways drag
// is recognised the page turns as the arrows turn it - the browser's picture
// of the old page, the new one drawn underneath - but the two animations are
// paused and set from how far the finger has gone, so both follow it. Let go
// past a fifth of the way and the turn plays on from there; short of that it
// plays back, the page is quietly turned back to where it was, and the turn
// ends with nothing changed.
//
// The pages call pageTurnDragFollow from their touchmove with the distance
// dragged and their own next and previous, and pageTurnDragRelease from their
// touchend when pageTurnDragHeld. Anywhere the browser cannot take the
// picture, pageTurnDragFollow says no and the page drags itself as before.
var pageTurnDrag = null;      // the turn a finger is holding
var pageTurnStarting = null;  // set while a drag starts its turn - see pageTurn
var pageTurnQuiet = false;    // set while a drag let go short puts its page back
var pageTurnTouch = null;     // where the current touch began, and on what
var pageTurnEndTaken = false; // the turn has just had this touch's end - see pageTurnHoldTouch

// Every touch, before the page's own handlers see it. A touch's events all go
// to the element it began on, even once that element has left the page -
// and turning the page redraws the grid the finger is on, so the cell it
// began on is thrown away and its events stop reaching the page's handlers,
// which are on the page. The drag then stopped dead wherever the finger was,
// paused for good. The turn listens on that element itself (pageTurnHoldTouch),
// which still hears its own events.
//
// And a touch that begins while a turn is still held - the last one's end
// somehow lost - lets that turn go first, rather than leaving it stuck.
document.addEventListener('touchstart', function (e) {
    if (pageTurnDrag) { pageTurnDragRelease(); }
    var t = e.touches && e.touches[0];
    pageTurnTouch = t ? { target: e.target, x: t.screenX } : null;
}, { capture: true, passive: true });

function pageTurnHoldTouch(drag) {
    var touch = pageTurnTouch;
    var el = touch && touch.target;
    if (!el || !el.addEventListener) { return; }
    function move(e) {
        var t = e.touches && e.touches[0];
        if (pageTurnDrag !== drag || !t) { return; }
        if (e.cancelable) { e.preventDefault(); }   // no scrolling under a turn
        var sign = drag.direction === 'left' ? -1 : 1;
        drag.progress = Math.max(0, Math.min(1, sign * (t.screenX - touch.x) / drag.width));
        pageTurnDragShow(drag);
    }
    function end() {
        el.removeEventListener('touchmove', move);
        el.removeEventListener('touchend', end);
        el.removeEventListener('touchcancel', end);
        if (pageTurnDrag !== drag) { return; }
        pageTurnDragRelease();
        // This listener hears the touch end first; the page's own handler
        // hears it next, as it bubbles. Finding no turn held, the page took
        // it for an ordinary swipe and started a second turn of its own - the
        // first cut off, the page jumping on or the slide starting over. So
        // for the rest of this event the turn still counts as held, and the
        // page lets it be.
        pageTurnEndTaken = true;
        setTimeout(function () { pageTurnEndTaken = false; }, 0);
    }
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
}

function pageTurnDragFollow(dx, width, next, previous) {
    if (pageTurnDrag && pageTurnDrag.manual) { return false; }   // see pageTurnDragSteer
    if (!pageTurnDrag) {
        if (!dx || !pageTurnCarriesSwipe()) { return false; }
        var forward = dx < 0;
        var drag = {
            direction: forward ? 'left' : 'right',
            back: forward ? previous : next,
            width: width || window.innerWidth,
            progress: 0, turn: null, anims: null, released: null
        };
        pageTurnStarting = drag;
        try { (forward ? next : previous)(); } finally { pageTurnStarting = null; }
        // Nowhere to turn to - the last year there is, say: the page drags
        // itself and springs back, as it always has.
        if (!drag.turn) { return false; }
        pageTurnDrag = drag;
        pageTurnHoldTouch(drag);
    }
    var sign = pageTurnDrag.direction === 'left' ? -1 : 1;
    pageTurnDrag.progress = Math.max(0, Math.min(1, sign * dx / pageTurnDrag.width));
    pageTurnDragShow(pageTurnDrag);
    return true;
}

function pageTurnDragHeld() {
    if (pageTurnEndTaken) { return true; }   // already let go - see pageTurnHoldTouch
    // One the browser would not let us steer is the page's own drag again:
    // its touchend handles it, and this is the end of it here.
    if (pageTurnDrag && pageTurnDrag.manual) { pageTurnDrag = null; return false; }
    return !!pageTurnDrag;
}

function pageTurnDragRelease() {
    var drag = pageTurnDrag;
    if (!drag) { return; }
    pageTurnDrag = null;
    drag.released = drag.progress > 0.2 ? 'go' : 'back';
    if (drag.anims) { pageTurnDragFinish(drag); }   // else when they exist - pageTurnDragSteer
}

// Once the browser has built the turn: its two animations, paused and made
// to move evenly, so the pages stay under the finger rather than running
// ahead of it on the ease-out curve.
function pageTurnDragSteer(drag) {
    var anims = document.documentElement.getAnimations({ subtree: true }).filter(function (a) {
        var pe = a.effect && a.effect.pseudoElement;
        return pe && /page-turn-(out|in)\)/.test(pe);
    });
    // A browser that runs the turn but will not hand over its animations
    // would play it out on its own the moment the drag began. Turned back at
    // once instead, and the rest of this drag is the page's own, as before.
    if (!anims.length) {
        pageTurnQuiet = true;
        try { drag.back(); } finally { pageTurnQuiet = false; }
        try { drag.turn.skipTransition(); } catch (e) { /* already over */ }
        if (pageTurnDrag === drag) { drag.manual = true; }
        return;
    }
    var away = drag.direction === 'left' ? '-100%' : '100%';
    var from = drag.direction === 'left' ? '100%' : '-100%';
    anims.forEach(function (a) {
        a.pause();
        var leaving = /-old\(/.test(a.effect.pseudoElement);
        try {
            a.effect.setKeyframes(leaving
                ? [{ transform: 'translateX(0)' }, { transform: 'translateX(' + away + ')' }]
                : [{ transform: 'translateX(' + from + ')' }, { transform: 'translateX(0)' }]);
        } catch (e) { /* the shared keyframes, eased - still follows */ }
    });
    drag.anims = anims;
    if (drag.released) { pageTurnDragFinish(drag); } else { pageTurnDragShow(drag); }
}

function pageTurnDragShow(drag) {
    if (!drag.anims) { return; }
    drag.anims.forEach(function (a) { a.currentTime = drag.progress * PAGE_TURN_MS; });
}

function pageTurnDragFinish(drag) {
    var anims = drag.anims;
    if (drag.released === 'go') {
        anims.forEach(function (a) { a.playbackRate = 1; a.play(); });
        return;
    }
    // Back the way it came, then the page itself put back under the picture
    // - out of sight, the new page being off the screen by then - and the
    // turn ended on the page that was there all along.
    function putBack() {
        pageTurnQuiet = true;
        try { drag.back(); } finally { pageTurnQuiet = false; }
        try { drag.turn.skipTransition(); } catch (e) { /* already over */ }
    }
    anims.forEach(function (a) { a.playbackRate = -1; a.play(); });
    anims[0].finished.then(putBack, putBack);
}

// The system can take a touch away mid-drag - a call, a gesture of its own -
// with no touchend; the page goes back as it would for a short drag.
document.addEventListener('touchcancel', function () {
    if (pageTurnDrag) {
        pageTurnDrag.progress = 0;
        pageTurnDragRelease();
    }
});

// Whether a swipe should hand its page straight to pageTurn as the finger
// lets go, rather than fling it off the screen by hand first. Wherever the
// browser can take the picture, yes: the turn carries on from the drag.
function pageTurnCarriesSwipe() {
    var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return !!document.startViewTransition && !still;
}

function pageTurnBusy() {
    return pageTurnCurrent !== null || Date.now() < pageTurnSlideUntil;
}

// The foot of the calendar bar, in the page's own pixels: how much of the top
// of the page's picture is cut off as it slides, so none of it is drawn over
// the bars. Nothing when the page starts below the bar - scrolled to the top.
function pageTurnClipLine(container) {
    var bar = document.querySelector('.calendarnav') || document.querySelector('.nav-bar');
    if (!bar) { return 0; }
    // With the strip the bar covers under itself on the dashboards, above
    // their frozen headers.
    var gap = parseFloat(getComputedStyle(bar).getPropertyValue('--calnav-gap')) || 0;
    var line = bar.getBoundingClientRect().bottom + gap - container.getBoundingClientRect().top;
    return Math.max(0, Math.round(line));
}

// The middle of what is on screen, in the page's own pixels: where Today's
// shrink centres, so the part being looked at shrinks into itself rather than
// towards the middle of a page that runs far below the screen.
function pageTurnViewCentre(container) {
    var bar = document.querySelector('.calendarnav') || document.querySelector('.nav-bar');
    var top = bar ? bar.getBoundingClientRect().bottom : 0;
    var middle = (Math.max(top, 0) + window.innerHeight) / 2;
    return Math.max(0, Math.round(middle - container.getBoundingClientRect().top));
}

// The Today button in the calendar bar: the page shrinks away as the one for
// today grows into its place (2026-11-09), rather than sliding - today is
// not a step to either side. go is the page's own goToCurrent..., which its
// own code also calls on its own with no animation (Day view, on load).
function pageTurnToday(go) {
    return pageTurn('today', go);
}

function pageTurn(direction, update) {
    var root = document.documentElement;
    var container = document.getElementById('main-container');
    var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // A drag let go short puts its page back without a turn of its own
    // (pageTurnDragRelease).
    if (!container || still || pageTurnQuiet) { return Promise.resolve(update()); }
    // A drag starting its turn: the finger steers it (pageTurnDragFollow).
    var drag = pageTurnStarting;

    if (!document.startViewTransition) {
        var slide = PAGE_TURN_SLIDE_IN[direction] || 'slide-left';
        container.classList.remove('slide-left', 'slide-right', 'slide-up', 'slide-down', 'slide-today');
        void container.offsetWidth;   // so the same slide twice running restarts
        container.classList.add(slide);
        setTimeout(function () { container.classList.remove(slide); }, PAGE_TURN_MS);
        pageTurnSlideUntil = Date.now() + PAGE_TURN_MS;
        return Promise.resolve(update());
    }

    // The leaving picture and the arriving page carry different names (see
    // style.css), swapped once the picture is taken.
    var token = {};
    pageTurnCurrent = token;
    // How far a swipe had dragged the page when it let go - nothing for the
    // arrows. The page puts itself back straight after this, before the
    // picture is taken, so the offset travels as a number instead.
    var dragged = drag ? null : /translateX\((-?[\d.]+)px\)/.exec(container.style.transform || '');
    root.style.setProperty('--page-turn-from', (dragged ? parseFloat(dragged[1]) : 0) + 'px');
    root.setAttribute('data-page-turn', direction);
    root.removeAttribute('data-page-turn-live');
    container.classList.remove('page-turn-in');
    container.classList.add('page-turn-out');
    root.style.setProperty('--page-turn-clip-out', pageTurnClipLine(container) + 'px');
    root.style.setProperty('--page-turn-origin-out', pageTurnViewCentre(container) + 'px');

    var drawnDone;
    var drawn = new Promise(function (resolve) { drawnDone = resolve; });
    var turn = document.startViewTransition(function () {
        if (pageTurnCurrent === token) {
            container.classList.remove('page-turn-out');
            container.classList.add('page-turn-in');
            // The menu, the panels and the toasts, named now so they come
            // after the arriving page - see "THE PAGE TURNING" in style.css.
            root.setAttribute('data-page-turn-live', '');
        }
        var done = new Promise(function (resolve) { resolve(update()); });
        // The redrawn page's text fitted now, while the old page's picture
        // is still held, rather than by the tables' observer mid-slide - see
        // fitTextWhenStill. Not under a finger: the drag must not freeze.
        if (!drag) {
            done = done.then(function (result) {
                if (typeof fitTextToContainer === 'function') {
                    clearTimeout(fitTextTimeout);
                    try { fitTextToContainer(); } catch (e) { /* the turn goes on */ }
                }
                return result;
            });
        }
        // Where the new page is cut off, measured once it is drawn - Day
        // view's turn into the next week has moved the scroll by then.
        if (pageTurnCurrent === token) {
            root.style.setProperty('--page-turn-clip-in', pageTurnClipLine(container) + 'px');
            root.style.setProperty('--page-turn-origin-in', pageTurnViewCentre(container) + 'px');
        }
        done.then(drawnDone, drawnDone);
        // Under a finger nothing waits: the page is held still until this
        // settles, and a drag that froze while the month was fetched would
        // not be following the finger. What arrives fills in on the way.
        var enough = new Promise(function (resolve) {
            setTimeout(resolve, drag ? 0 : PAGE_TURN_WAIT_MS);
        });
        return Promise.race([done, enough]).catch(function (e) { console.error(e); });
    });
    // A turn taken during this one cuts it short; the browser's own
    // complaint about that is not an error.
    turn.ready.catch(function () {});
    if (drag) {
        drag.turn = turn;
        turn.ready.then(function () { pageTurnDragSteer(drag); }, function () {});
    }
    turn.finished.catch(function () {}).then(function () {
        if (pageTurnCurrent !== token) { return; }   // a newer turn owns the names now
        pageTurnCurrent = null;
        root.removeAttribute('data-page-turn');
        root.removeAttribute('data-page-turn-live');
        container.classList.remove('page-turn-out', 'page-turn-in');
    });
    return Promise.all([drawn, turn.updateCallbackDone.catch(function () {})])
        .then(function () {});
}

/* What the delete-category dialogs say. An income category some recurring
   expense is paid back into (payback.py) says which, because deleting it
   stops that money being expected. Resolves to the sentence to show. */
window.categoryDeleteMessage = function (categoryId, categoryType) {
    var base = 'Are you sure you want to delete this category? Past entries for this category will be added to Uncategorized and future entries will be deleted.';
    if (categoryType !== 'income') { return Promise.resolve(base); }
    return fetch('/api/payback/paid-into?category_id=' + encodeURIComponent(categoryId))
        .then(function (r) { return r.json(); })
        .then(function (res) {
            var plans = (res && res.plans) || [];
            if (!plans.length) { return base; }
            var names = plans.length === 1 ? plans[0]
                      : plans.slice(0, -1).join(', ') + ' and ' + plans[plans.length - 1];
            return base + ' ' + names + (plans.length === 1 ? ' is' : ' are') +
                   ' paid back into it: nothing more will be expected back for ' +
                   (plans.length === 1 ? 'it' : 'them') + '.';
        })
        .catch(function () { return base; });
};
