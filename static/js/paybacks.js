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
 */
window.paybacks = window.paybacks || (function () {
    'use strict';

    var NEW = '__new';
    var categories = null;
    var loading = null;
    var attached = {};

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

    function rows(prefix) { return $('#' + prefix + '-payback-rows'); }
    function currency(prefix) { return $('#' + prefix + '-payback').attr('data-currency') || '$'; }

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
        value.placeholder = '50';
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
        kind.value = (payer && payer.kind) || 'percent';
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

    return {attach: attach, extend: extend, fill: fill, reset: reset};
})();
