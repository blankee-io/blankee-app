/* "Paid back by" - who sends part of a recurring expense back (1.76.0).
 *
 * Pairs with templates/_payback_fields.html (one per form, by prefix). Each
 * form that offers it calls, once:
 *
 *     paybacks.attach('add')
 *
 * and, building the request it sends:
 *
 *     paybacks.extend('add', formData)
 *
 * which adds formData.paybacks - [{category_id, kind, value}], an empty list
 * when nobody pays it back. paybacks.fill(prefix, list) draws a plan's payers
 * when an edit opens; paybacks.reset(prefix) clears the rows.
 *
 * Each row is an income category, an amount and what the amount is - a share
 * of each occurrence (%) or a fixed sum. "New category..." makes an income
 * category through the same route the categories page uses.
 *
 * One charge that has happened, with no plan needed:
 *
 *     paybacks.charge('expense', entryId, '$').then(function (lines) { ... })
 *
 * opens the same rows in a dialog, each with the day the money is due, and
 * saves them (payback.set_charge). Resolves to what is now expected and what
 * has come - [{name, amount, date, received}] - or null when nothing was
 * saved.
 */
window.paybacks = window.paybacks || (function () {
    'use strict';

    var NEW = '__new';
    var categories = null;
    var loading = null;
    var attached = {};
    // The rows of a dialog, which has no ids of its own: {prefix: {rows, currency, today}}.
    var held = {};
    var madeCategory = false;

    function load() {
        if (categories) { return $.Deferred().resolve(categories).promise(); }
        if (loading) { return loading; }
        loading = $.getJSON('/api/payback/categories').then(function (body) {
            categories = (body && body.categories) || [];
            loading = null;
            return categories;
        }, function () {
            loading = null;
            categories = categories || [];
            return categories;
        });
        return loading;
    }

    function rows(prefix) { return held[prefix] ? $(held[prefix].rows) : $('#' + prefix + '-payback-rows'); }
    function currency(prefix) {
        return held[prefix] ? held[prefix].currency : ($('#' + prefix + '-payback').attr('data-currency') || '$');
    }

    function fillOptions(select, chosen) {
        select.innerHTML = '';
        var none = document.createElement('option');
        none.value = '';
        none.textContent = 'Choose a category';
        select.appendChild(none);
        (categories || []).forEach(function (c) {
            var o = document.createElement('option');
            o.value = String(c.id);
            o.textContent = c.name;
            select.appendChild(o);
        });
        var add = document.createElement('option');
        add.value = NEW;
        add.textContent = 'New category…';
        select.appendChild(add);
        select.value = chosen ? String(chosen) : '';
        if (chosen && select.value !== String(chosen)) { select.value = ''; }
        select.dataset.previous = select.value;
    }

    function refreshAll() {
        Object.keys(attached).forEach(function (p) {
            rows(p).find('select.payback-category').each(function () {
                fillOptions(this, this.dataset.previous);
            });
        });
    }

    function newCategory(select) {
        var input = null;
        showConfirmModal({
            title: 'New income category',
            message: 'Where the money paid back comes in.',
            bodyHtml: '<input type="text" class="payback-new-name" maxlength="20" placeholder="Category name">',
            confirmText: 'Add',
            stack: true,
            onReady: function (bodyEl) {
                input = bodyEl.querySelector('.payback-new-name');
                if (input) { input.focus(); }
            }
        }).then(function (ok) {
            var name = input ? input.value.trim() : '';
            if (!ok || !name) {
                select.value = select.dataset.previous || '';
                return;
            }
            $.post('/add_income_category', {name: name}).then(function (resp) {
                if (!resp || resp.status !== 'success' || !resp.new_category_id) {
                    showToast((resp && resp.message) || 'The category could not be added.', 'error');
                    select.value = select.dataset.previous || '';
                    return;
                }
                categories = (categories || []).concat([{id: resp.new_category_id, name: resp.category_name || name}]);
                select.dataset.previous = String(resp.new_category_id);
                madeCategory = true;
                refreshAll();
            }, function (xhr) {
                var msg = xhr.responseJSON && xhr.responseJSON.message;
                showToast(msg || 'The category could not be added.', 'error');
                select.value = select.dataset.previous || '';
            });
        });
    }

    function addRow(prefix, payer) {
        var row = document.createElement('div');
        row.className = 'payback-row';

        var select = document.createElement('select');
        select.className = 'payback-category';
        select.setAttribute('aria-label', 'Income category the money comes back into');
        fillOptions(select, payer && payer.category_id);
        select.addEventListener('change', function () {
            if (select.value === NEW) { newCategory(select); }
            else { select.dataset.previous = select.value; }
        });

        var amount = document.createElement('div');
        amount.className = 'payback-amount';
        var value = document.createElement('input');
        value.type = 'number';
        value.className = 'payback-value';
        value.min = '0';
        value.step = 'any';
        value.inputMode = 'decimal';
        value.placeholder = held[prefix] ? '0.00' : '50';
        value.setAttribute('aria-label', 'How much comes back');
        if (payer && payer.value) { value.value = payer.value; }
        var kind = document.createElement('select');
        kind.className = 'payback-kind';
        kind.setAttribute('aria-label', 'A share or a fixed amount');
        [['percent', '%'], ['fixed', currency(prefix)]].forEach(function (k) {
            var o = document.createElement('option');
            o.value = k[0];
            o.textContent = k[1];
            kind.appendChild(o);
        });
        kind.value = (payer && payer.kind) || (held[prefix] ? 'fixed' : 'percent');
        amount.appendChild(value);
        amount.appendChild(kind);

        var remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'remove-day-btn payback-remove';
        remove.title = 'Remove';
        remove.innerHTML = '<i class="fa-solid fa-xmark"></i>';
        remove.addEventListener('click', function () { row.remove(); });

        row.appendChild(select);
        row.appendChild(amount);
        row.appendChild(remove);
        if (held[prefix]) {
            var when = document.createElement('label');
            when.className = 'payback-when';
            var says = document.createElement('span');
            says.textContent = 'Pays it back on';
            var day = document.createElement('input');
            day.type = 'date';
            day.className = 'payback-date';
            day.value = (payer && payer.date) || held[prefix].today;
            // A day already past stays as it is until it is changed.
            day.min = day.value < held[prefix].today ? day.value : held[prefix].today;
            when.appendChild(says);
            when.appendChild(day);
            row.appendChild(when);
        }
        rows(prefix).append(row);
        return row;
    }

    function attach(prefix) {
        if (attached[prefix] || !$('#' + prefix + '-payback').length) { return; }
        attached[prefix] = true;
        $('#' + prefix + '-payback-add').on('click', function () {
            load().then(function () {
                var row = addRow(prefix, null);
                $(row).find('select.payback-category').trigger('focus');
            });
        });
    }

    function reset(prefix) { rows(prefix).empty(); }

    function fill(prefix, list) {
        reset(prefix);
        if (!list || !list.length) { return; }
        load().then(function () {
            reset(prefix);
            list.forEach(function (p) { addRow(prefix, p); });
        });
    }

    function collect(prefix) {
        var out = [];
        rows(prefix).find('.payback-row').each(function () {
            var cid = $(this).find('select.payback-category').val();
            var value = parseFloat($(this).find('input.payback-value').val());
            var kind = $(this).find('select.payback-kind').val();
            if (cid && cid !== NEW && value > 0) {
                out.push({category_id: parseInt(cid, 10), kind: kind, value: value});
            }
        });
        return out;
    }

    function extend(prefix, data) {
        if (attached[prefix]) { data.paybacks = collect(prefix); }
        return data;
    }

    /* ---- one charge ---------------------------------------------------- */

    function shortDate(iso) {
        var d = new Date(iso + 'T00:00:00');
        return isNaN(d) ? iso : d.toLocaleDateString(undefined, {month: 'short', day: 'numeric'});
    }

    function money(symbol, n) {
        return symbol + Number(n || 0).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2});
    }

    // "Natalie $75.00 · Dec 20", or that it came. Text, for the caller to escape.
    function says(line, symbol) {
        return line.name + ' ' + money(symbol, line.amount) + (line.received ? ' came ' : ' \u00b7 ') + shortDate(line.date);
    }

    var open = false;

    function charge(entryType, entryId, symbol) {
        if (open) { return Promise.resolve(null); }
        open = true;
        madeCategory = false;
        symbol = symbol || '$';
        return Promise.all([
            fetch('/api/payback/charge?entry_type=' + encodeURIComponent(entryType) + '&entry_id=' + encodeURIComponent(entryId),
                  {headers: {'Accept': 'application/json'}, cache: 'no-store'}).then(function (r) { return r.json(); }),
            load()
        ]).then(function (got) {
            var res = got[0];
            if (!res || res.status !== 'success') {
                showToast((res && res.message) || 'Could not open that.', 'error');
                return null;
            }
            var lines = res.item.lines.filter(function (l) { return !l.received; }).map(function (l) {
                return {category_id: l.category_id, kind: 'fixed', value: l.amount, date: l.date};
            });
            return round(res.item, symbol, lines);
        }).catch(function () {
            showToast('Could not reach the server.', 'error');
            return null;
        }).then(function (lines) {
            open = false;
            delete held.charge;
            delete attached.charge;
            // The page's own lists do not hold a category made here.
            if (madeCategory) { _reloadWhenQuiet(); }
            return lines;
        });
    }

    function round(item, symbol, lines) {
        // One opening of the dialog; a refusal opens it again with the rows
        // as they were.
        var sent = [];
        return showConfirmModal({
            title: 'Paid back',
            message: (item.name ? item.name + ' \u00b7 ' : '') + money(symbol, item.amount) + ' on ' + shortDate(item.date),
            bodyHtml: '<div class="payback payback-charge">' +
                        '<ul class="payback-came"></ul>' +
                        '<div class="payback-rows"></div>' +
                        '<button type="button" class="add-day-btn payback-add">+ Someone pays part back</button>' +
                      '</div>',
            confirmText: 'Save',
            stack: true,
            onReady: function (bodyEl) {
                var wrap = bodyEl.querySelector('.payback-charge');
                held.charge = {rows: wrap.querySelector('.payback-rows'), currency: symbol, today: item.today};
                attached.charge = true;
                item.lines.filter(function (l) { return l.received; }).forEach(function (l) {
                    var li = document.createElement('li');
                    li.textContent = says(l, symbol);
                    wrap.querySelector('.payback-came').appendChild(li);
                });
                (lines.length ? lines : [null]).forEach(function (l) { addRow('charge', l); });
                wrap.querySelector('.payback-add').addEventListener('click', function () { addRow('charge', null); });
                // Enter on one of its buttons presses the button; the dialog
                // would take it as Save.
                wrap.addEventListener('keydown', function (e) {
                    if (e.key === 'Enter' && e.target.closest('button')) { e.stopPropagation(); }
                });
            },
            beforeClose: function () { sent = chargeRows(); }
        }).then(function (ok) {
            if (!ok) { return null; }
            return fetch('/payback/charge', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({entry_type: item.entry_type, entry_id: item.entry_id, lines: sent})
            }).then(function (r) { return r.json(); }).then(function (res) {
                if (!res || res.status !== 'success') {
                    showToast((res && res.message) || 'Could not save that.', 'error');
                    return round(item, symbol, sent);
                }
                if (window.bankSplitRows) { window.bankSplitRows.forget(); }
                if (res.changed) {
                    // The daily view fetches its entries again; any other
                    // page of entries is drawn afresh once nothing is open.
                    if (document.getElementById('dashboard-d-body')) { refreshAfterBucketAnswers([]); }
                    else if (typeof window.blankeeBucketRefresh === 'function') { _reloadWhenQuiet(); }
                }
                return res.lines;
            }, function () {
                showToast('Could not reach the server.', 'error');
                return round(item, symbol, sent);
            });
        });
    }

    // Every row as it stands, the half-filled ones too, for the server to say
    // what is missing. A row nothing was put in is not a payer.
    function chargeRows() {
        var out = [];
        rows('charge').find('.payback-row').each(function () {
            var cid = $(this).find('select.payback-category').val();
            var value = $(this).find('input.payback-value').val();
            if ((!cid || cid === NEW) && !value) { return; }
            out.push({category_id: cid && cid !== NEW ? parseInt(cid, 10) : null,
                      kind: $(this).find('select.payback-kind').val(), value: parseFloat(value) || 0,
                      date: $(this).find('input.payback-date').val()});
        });
        return out;
    }

    return {attach: attach, extend: extend, fill: fill, reset: reset, charge: charge, says: says};
})();
