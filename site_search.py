"""
The search in the nav bar: one box over everything a person has.

Every result is a link to the page that shows the thing, and the page lands
on it - the day view on the entry's own row, a list searched for the name, a
setting scrolled to (script.js, "LANDING FROM A SEARCH"). A link names things
by what they are - a date, a category, an amount, a name - and not by a row's
id: a Redis-first row carries a temporary id until the flush writes it, and a
link made in those seconds would go nowhere.

A query is split into words and every word has to be found, in any order:
"rent dec", "wayfair 1814". A word with letters is looked for anywhere in a
thing's text. One that is a number is an amount, a day or a year, and has to
match a whole one - "25" is not everything with a 25 in it.

Read only, from the same caches the pages draw from. The query travels in a
POST body (middleware.py's skip_paths) so that what a person looks for is not
written into a web server's access log.
"""

import re
import unicodedata
from datetime import date, datetime
from email.utils import parsedate_to_datetime
from typing import Any, Dict, Iterable, List, Optional, Set, Tuple

from flask import url_for

from log_config import get_logger, log_warning

logger = get_logger(__name__)

TAG = 'SEARCH'

MIN_LENGTH = 2
MAX_LENGTH = 80
MAX_WORDS = 8

# How many of each kind are sent at first, and once more is asked for.
SHOWN = {'entries': 12, 'planned': 6}
SHOWN_DEFAULT = 5
SHOWN_MORE = 100

CURRENCY = {'USD': '$', 'EUR': '€', 'GBP': '£', 'JPY': '¥', 'CAD': 'C$',
            'AUD': 'A$', 'CHF': 'Fr', 'CNY': '¥', 'INR': '₹', 'MXN': 'Mex$'}

TITLES = {'entries': 'Entries', 'planned': 'Planned', 'categories': 'Categories', 'recurring': 'Recurring',
          'accounts': 'Accounts', 'bundles': 'Bundles', 'jobs': 'Jobs', 'notifications': 'Notifications',
          'pages': 'Pages and settings'}


# ----------------------------------------------------------------- matching

def fold(text: Any) -> str:
    """Lower case, accents off: "Cafe" finds "Café"."""
    flat = unicodedata.normalize('NFKD', str(text or ''))
    return ''.join(ch for ch in flat if not unicodedata.combining(ch)).lower()


_NUMBER = re.compile(r'^[$€£¥₹]?\d[\d,]*(\.\d{1,2})?$')


def words(query: str) -> List[str]:
    return [w for w in fold(query).split() if w][:MAX_WORDS]


def _is_number(word: str) -> bool:
    return bool(_NUMBER.match(word))


def amount_words(amount: Optional[float]) -> Set[str]:
    """What a number may be typed as to mean this amount."""
    if amount is None:
        return set()
    value = abs(float(amount))
    whole = f'{value:.2f}'
    return {whole, whole.split('.')[0], whole.rstrip('0').rstrip('.')}


def date_words(day: Optional[date]) -> Set[str]:
    """The same for a date: 2026-12-01, 12/1, 12/1/2026, december, dec, tuesday, 1, 2026."""
    if day is None:
        return set()
    m, d, y = day.month, day.day, day.year
    return {day.isoformat(), f'{y}-{m:02d}', f'{m}/{d}', f'{m:02d}/{d:02d}', f'{m}/{d}/{y}', f'{m:02d}/{d:02d}/{y}',
            f'{m}/{d}/{y % 100:02d}', f'{m:02d}/{d:02d}/{y % 100:02d}', str(d), f'{d}st', f'{d}nd', f'{d}rd', f'{d}th',
            str(y), day.strftime('%B').lower(), day.strftime('%b').lower(), day.strftime('%A').lower(),
            day.strftime('%a').lower()}


class Text:
    """One thing's searchable self."""

    def __init__(self, parts: Iterable[Any], amount: Optional[float] = None, day: Optional[date] = None):
        self.text = fold(' '.join(str(p) for p in parts if p))
        self.tokens = set(re.split(r'[^0-9a-z./-]+', self.text))
        self.amounts = amount_words(amount)
        self.days = date_words(day)

    def matches(self, query_words: List[str]) -> bool:
        return all(self._has(w) for w in query_words)

    def _has(self, word: str) -> bool:
        plain = word.rstrip('.,')
        if _is_number(plain):
            bare = plain.lstrip('$€£¥₹').replace(',', '')
            return bare in self.amounts or bare in self.days or bare in self.tokens
        if plain in self.days:
            return True
        # A date typed with slashes is a date and nothing else.
        if re.match(r'^\d+[/-]\d+([/-]\d+)?$', plain):
            return plain in self.tokens
        return word in self.text


def _rank(title: str, query: str) -> int:
    """Exactly it, starts with it, has a word starting with it, has it somewhere."""
    t, q = fold(title), fold(query).strip()
    if t == q:
        return 0
    if t.startswith(q):
        return 1
    return 2 if any(part.startswith(q) for part in t.split()) else 3


# ------------------------------------------------------------------ reading

def _rows(table: str, user_id: int) -> List[Dict[str, Any]]:
    import redis_manager
    return redis_manager.get_table_cache(table, user_id) or []


def _day(value: Any) -> Optional[date]:
    if value is None or value == '':
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    text = str(value)
    try:
        return parsedate_to_datetime(text).date() if 'GMT' in text else date.fromisoformat(text[:10])
    except (ValueError, TypeError):
        return None


def _symbol(user_id: int) -> str:
    """The person's currency, from their settings: the login's user object does not carry it."""
    import json
    import redis_manager
    code = None
    try:
        cached = redis_manager._redis_client.get(f'users:v1:{user_id}') if redis_manager._redis_client else None
        code = json.loads(cached).get('currency_type') if cached else None
        if not code:
            from db_connections import get_db_pool
            with get_db_pool().get_cursor(dictionary=True) as cursor:
                cursor.execute('SELECT currency_type FROM users WHERE id = %s', (user_id,))
                code = (cursor.fetchone() or {}).get('currency_type')
    except Exception as e:
        log_warning(logger, TAG, f'user {user_id}: currency not read: {e}')
    return CURRENCY.get(code or 'USD', '$')


def _money(amount: float, symbol: str) -> str:
    return f'{"-" if amount < 0 else ""}{symbol}{abs(amount):,.2f}'


def _pretty(day: date) -> str:
    return f'{day.strftime("%a")}, {day.strftime("%b")} {day.day}, {day.year}'


def _flag(value: Any) -> bool:
    try:
        return bool(int(value or 0))
    except (TypeError, ValueError):
        return False


def _int(value: Any) -> Optional[int]:
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _bank_words(user_id: int) -> Dict[Tuple[str, str], str]:
    """{(entry_type, entry_id): what the bank called it}."""
    import bank_split
    from bank_redis import get_linked_transactions
    out = {}
    for t in get_linked_transactions(user_id) or []:
        kind = str(t.get('imported_entry_type') or '')
        if not kind:
            continue
        name = t.get('merchant_name') or t.get('description') or ''
        both = ' '.join(dict.fromkeys(str(p) for p in (t.get('merchant_name'), t.get('description')) if p))
        for i in bank_split.entry_ids(t):
            out[(kind, str(i))] = (name, both)
    return out


def _entries(user_id: int, query_words: List[str], symbol: str) -> Tuple[List[Dict], List[Dict]]:
    """(what has happened, newest first; what is planned, soonest first)."""
    bank = _bank_words(user_id)
    cards = {_int(a.get('id')): a.get('name') or '' for a in _rows('credit_accounts', user_id)}
    done: List[Tuple[date, Dict]] = []
    ahead: List[Tuple[date, Dict]] = []
    for kind, table, cats in (('income', 'income_entries', 'income_categories'),
                              ('expense', 'expense_entries', 'expense_categories'),
                              ('c_expense', 'c_expense_entries', 'c_expense_categories')):
        by_id = {_int(c.get('id')): c for c in _rows(cats, user_id)}
        for e in _rows(table, user_id):
            cat = by_id.get(_int(e.get('category_id')))
            day = _day(e.get('date'))
            try:
                amount = float(e.get('amount') or 0)
            except (TypeError, ValueError):
                continue
            if cat is None or day is None or abs(amount) < 0.005:
                continue
            name = cat.get('name') or ''
            if kind == 'c_expense' and name == 'Starting Balance':
                continue    # the day view does not draw it
            card = cards.get(_int(cat.get('account_id')), '') if kind == 'c_expense' else ''
            planned = _flag(e.get('is_bucket'))
            called, described = bank.get((kind, str(e.get('id'))), ('', ''))
            said = ['planned forecast' if planned else '', 'income' if kind == 'income' else 'expense',
                    'credit' if card else '', 'pending' if _flag(e.get('pending')) else '']
            if not Text([name, card, described] + said, amount, day).matches(query_words):
                continue
            detail = [card, called if fold(called) != fold(name) else '',
                      'Planned' if planned else ('To confirm' if _flag(e.get('pending')) else '')]
            item = {'title': name, 'date': _pretty(day), 'detail': ' · '.join(d for d in detail if d),
                    'amount': _money(amount, symbol), 'tone': {'income': 'income', 'expense': 'expense'}.get(kind, 'credit'),
                    'icon': 'fa-calendar-day',
                    'url': url_for('dashboard_d', date=day.isoformat(),
                                   find=f'{kind}:{e.get("category_id")}', amount=f'{amount:.2f}')}
            (ahead if planned else done).append((day, item))
    done.sort(key=lambda p: p[0], reverse=True)
    ahead.sort(key=lambda p: p[0])
    return [i for _, i in done], [i for _, i in ahead]


def _categories(user_id: int, query_words: List[str], query: str) -> List[Dict]:
    out = []
    for kind, cats, groups in (('Income', 'income_categories', 'income_category_groups'),
                               ('Expense', 'expense_categories', 'expense_category_groups')):
        group_names = {_int(g.get('id')): g.get('name') or '' for g in _rows(groups, user_id)}
        for c in _rows(cats, user_id):
            name = c.get('name') or ''
            # A card's payment category and a bundle's belong to the card and
            # the bundle, which are found themselves.
            if not name or name == 'Starting Balance' or _flag(c.get('is_bundle')) or _flag(c.get('is_credit_account')):
                continue
            group = group_names.get(_int(c.get('group_id')), '')
            if Text([name, 'category']).matches(query_words):
                out.append({'title': name, 'icon': 'fa-folder',
                            'detail': ' · '.join(d for d in (kind + ' category', group,
                                                             'Hidden' if _flag(c.get('hidden')) else '') if d),
                            'url': url_for('manage_categories', find=name)})
        for name in group_names.values():
            if name and Text([name, 'group']).matches(query_words):
                out.append({'title': name, 'icon': 'fa-folder-tree', 'detail': kind + ' group',
                            'url': url_for('manage_categories', find=name)})
    return sorted(out, key=lambda i: (_rank(i['title'], query), fold(i['title'])))


def _recurring(user_id: int, query_words: List[str], query: str, symbol: str) -> List[Dict]:
    cards = {_int(a.get('id')): a.get('name') or '' for a in _rows('credit_accounts', user_id)}
    out, seen = [], set()
    for label, table, cats, endpoint in (('Recurring income', 'recurring_income', 'income_categories', 'recurring_income'),
                                         ('Recurring expense', 'recurring_expense', 'expense_categories', 'recurring_expense'),
                                         ('Recurring credit expense', 'recurring_c_expense', 'c_expense_categories',
                                          'recurring_ca_expense')):
        by_id = {_int(c.get('id')): c for c in _rows(cats, user_id)}
        # One for each category, however many price changes its chain holds:
        # the latest link, which is the one the page names it by.
        for r in sorted(_rows(table, user_id), key=lambda r: str(r.get('start_date') or ''), reverse=True):
            cat = by_id.get(_int(r.get('category_id')))
            if cat is None or (table, cat.get('id')) in seen:
                continue
            seen.add((table, cat.get('id')))
            name = cat.get('name') or ''
            card = cards.get(_int(cat.get('account_id')), '') if table == 'recurring_c_expense' else ''
            try:
                amount = float(r.get('amount') or 0)
            except (TypeError, ValueError):
                amount = 0.0
            if not Text([name, card, 'recurring'], amount).matches(query_words):
                continue
            link = {'find': name}
            if card:
                link['account'] = cat.get('account_id')
            out.append({'title': name, 'detail': ' · '.join(d for d in (label, card) if d),
                        'amount': _money(amount, symbol) if amount else '', 'icon': 'fa-repeat',
                        'tone': 'income' if table == 'recurring_income' else ('credit' if card else 'expense'),
                        'url': url_for(endpoint, **link)})
    return sorted(out, key=lambda i: (_rank(i['title'], query), fold(i['title'])))


def _accounts(user_id: int, query_words: List[str], query: str) -> List[Dict]:
    out = []
    for a in _rows('credit_accounts', user_id):
        name = a.get('name') or ''
        if name and Text([name, a.get('mask'), 'credit account card']).matches(query_words):
            out.append({'title': name, 'detail': 'Credit account', 'icon': 'fa-credit-card',
                        'url': url_for('credit_accounts', find=name)})
    try:
        from bank_redis import _get_all_linked_accounts_raw
        banks = {_int(c.get('id')): c.get('institution_name') or '' for c in _rows('linked_connections', user_id)}
        for a in _get_all_linked_accounts_raw(user_id) or []:
            name = a.get('alias') or a.get('account_name') or ''
            bank = banks.get(_int(a.get('connection_id')), '')
            if name and _flag(a.get('is_active', 1)) and Text(
                    [name, a.get('account_name'), bank, a.get('mask'), 'bank account']).matches(query_words):
                out.append({'title': name, 'detail': ' · '.join(d for d in ('Bank account', bank) if d),
                            'icon': 'fa-building-columns', 'url': url_for('settings', focus='bank')})
    except Exception as e:
        log_warning(logger, TAG, f'user {user_id}: bank accounts not searched: {e}')
    return sorted(out, key=lambda i: (_rank(i['title'], query), fold(i['title'])))


def _bundles(user_id: int, query_words: List[str], query: str, symbol: str) -> List[Dict]:
    out = []
    bundles = {_int(b.get('id')): b for b in _rows('bundles', user_id)}
    for bid, b in bundles.items():
        name = b.get('name') or ''
        if name and Text([name, 'bundle']).matches(query_words):
            out.append({'title': name, 'detail': 'Bundle', 'icon': 'fa-boxes-stacked',
                        'url': url_for('bundles', bundle=name)})
    for i in _rows('bundle_items', user_id):
        b = bundles.get(_int(i.get('bundle_id')))
        name = i.get('name') or ''
        if b is None or not name:
            continue
        day = _day(i.get('date'))
        try:
            amount = float(i.get('value') or 0)
        except (TypeError, ValueError):
            amount = 0.0
        if Text([name, i.get('description'), b.get('name'), 'bundle item'], amount, day).matches(query_words):
            out.append({'title': name, 'detail': f'In {b.get("name")}', 'date': _pretty(day) if day else '',
                        'amount': _money(amount, symbol) if amount else '', 'icon': 'fa-boxes-stacked',
                        'url': url_for('bundles', bundle=b.get('name') or '', find=name)})
    return sorted(out, key=lambda i: (_rank(i['title'], query), fold(i['title'])))


def _jobs(user_id: int, query_words: List[str], query: str) -> List[Dict]:
    import loaf_data
    out = [{'title': s.get('name') or '', 'detail': 'Job', 'icon': 'fa-briefcase',
            'url': url_for('jobs', find=s.get('name') or '')}
           for s in loaf_data.get_shelves(user_id) or []
           if s.get('name') and Text([s.get('name'), 'job']).matches(query_words)]
    return sorted(out, key=lambda i: (_rank(i['title'], query), fold(i['title'])))


def _notifications(user_id: int, query_words: List[str]) -> List[Dict]:
    from html import unescape
    from db_connections import get_db_pool
    with get_db_pool().get_cursor(dictionary=True) as cursor:
        cursor.execute("SELECT id, message, date FROM notifications WHERE user_id = %s ORDER BY date DESC, id DESC", (user_id,))
        rows = cursor.fetchall() or []
    out = []
    for n in rows:
        text = ' '.join(unescape(re.sub(r'<[^>]+>', ' ', n.get('message') or '')).split())
        day = _day(n.get('date'))
        if text and Text([text, 'notification'], day=day).matches(query_words):
            out.append({'title': text if len(text) <= 120 else text[:117].rstrip() + '…', 'detail': '', 'icon': 'fa-bell',
                        'date': _pretty(day) if day else '', 'url': url_for('notifications', focus=f'notification:{n["id"]}')})
    return out


def _pages(query_words: List[str], query: str, has_bank: bool) -> List[Dict]:
    """The menu, and the settings worth finding by name."""
    page = [('Summary View', 'dashboard overview bills', 'dashboard_summary', {}),
            ('Day View', 'daily dashboard today', 'dashboard_d', {}),
            ('Week View', 'weekly dashboard', 'dashboard', {}),
            ('Month View', 'three month dashboard', 'dashboard_3m', {}),
            ('Month Overview', 'monthly calendar dashboard', 'dashboard_m', {}),
            ('Year Overview', 'yearly calendar dashboard', 'dashboard_y', {}),
            ('Jobs', 'pay work wages shelf', 'jobs', {}),
            ('Categories', 'manage groups folders', 'manage_categories', {}),
            ('Recurring Income', 'wages salary paycheck', 'recurring_income', {}),
            ('Recurring Expenses', 'bills subscriptions', 'recurring_expense', {}),
            ('Recurring Credit Expenses', 'card subscriptions', 'recurring_ca_expense', {}),
            ('Credit Accounts', 'cards payment plan interest', 'credit_accounts', {}),
            ('Bundles', 'trip project plan', 'bundles', {}),
            ('Notifications', 'alerts bell', 'notifications', {}),
            ('Settings', 'preferences options', 'settings', {}),
            ('Profile', 'account name picture email', 'profile', {})]
    if has_bank:
        page.append(('Suggested Recurring', 'suggestions bank', 'recurring_suggested', {}))
    setting = [('Email Notifications', 'alerts mail', 'settings', 'email-notifications-form'),
               ('Currency', 'dollar euro symbol money', 'settings', 'currency-type-form'),
               ('Balance Threshold', 'warning low minimum', 'settings', 'balance-threshold-form'),
               ('Landing Page', 'start home default dashboard', 'settings', 'landing-page-form'),
               ('Friday Start Week', 'goofy week mode', 'settings', 'goofy-week-form'),
               ('Balance Corrections', 'shortfall extra uncategorized', 'settings', 'balance-corrections-group'),
               ('Bank Connections', 'simplefin link sync', 'settings', 'bank'),
               ('AI Categorization', 'claude anthropic key', 'settings', 'ai'),
               ('Change Password', 'security login', 'profile', 'password-change-form'),
               ('Two-Factor Login (MFA)', 'security authenticator code 2fa', 'profile', 'mfa-enable-form')]
    from providers import get_enrichment_provider
    if getattr(get_enrichment_provider(), 'name', '') != 'claude':
        # Switched off for the installation: Settings has no such section.
        setting = [s for s in setting if s[3] != 'ai']
    out = []
    for title, extra, endpoint, _ in page:
        if Text([title, extra, 'page']).matches(query_words):
            out.append({'title': title, 'detail': 'Page', 'icon': 'fa-arrow-right', 'url': url_for(endpoint)})
    for title, extra, endpoint, focus in setting:
        if Text([title, extra, 'setting']).matches(query_words):
            out.append({'title': title, 'detail': 'In ' + endpoint.capitalize(), 'icon': 'fa-sliders',
                        'url': url_for(endpoint, focus=focus)})
    return sorted(out, key=lambda i: (_rank(i['title'], query), fold(i['title'])))


def search(user_id: int, query: str, more: str = '', has_bank: bool = False) -> Dict[str, Any]:
    """
    {'groups': [{'key', 'title', 'total', 'items'}]} for a query, the kinds
    with nothing left out. `more` names one kind to send up to SHOWN_MORE of,
    by itself.
    """
    query = (query or '').strip()[:MAX_LENGTH]
    query_words = words(query)
    if len(query) < MIN_LENGTH or not query_words:
        return {'groups': []}
    symbol = _symbol(user_id)
    entries: Optional[Tuple[List[Dict], List[Dict]]] = None

    def both() -> Tuple[List[Dict], List[Dict]]:
        nonlocal entries
        if entries is None:
            entries = _entries(user_id, query_words, symbol)
        return entries

    kinds = (('pages', lambda: _pages(query_words, query, has_bank)),
             ('categories', lambda: _categories(user_id, query_words, query)),
             ('recurring', lambda: _recurring(user_id, query_words, query, symbol)),
             ('accounts', lambda: _accounts(user_id, query_words, query)),
             ('bundles', lambda: _bundles(user_id, query_words, query, symbol)),
             ('jobs', lambda: _jobs(user_id, query_words, query)),
             ('entries', lambda: both()[0]),
             ('planned', lambda: both()[1]),
             ('notifications', lambda: _notifications(user_id, query_words)))
    groups = []
    for key, find in kinds:
        if more and more != key:
            continue
        try:
            found = find()
        except Exception as e:
            # One kind that cannot be read must not cost the rest.
            log_warning(logger, TAG, f'user {user_id}: {key} not searched: {type(e).__name__}: {e}')
            continue
        if found:
            limit = SHOWN_MORE if more else SHOWN.get(key, SHOWN_DEFAULT)
            groups.append({'key': key, 'title': TITLES[key], 'total': len(found), 'items': found[:limit]})
    return {'groups': groups}
