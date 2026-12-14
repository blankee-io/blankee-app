"""
Transaction import from the bank feed.

What the previous vendor's webhook did in a thousand lines of app.py, done
as a pull: ask the provider for the transactions since the last time,
store them, and hand the posted ones to the budget. The whole of "a bank
spoke" lives in this one file - the pull and its rules first, the budget
side (entries, guesses, forecasts, the notification) after.

The rules that are not obvious from the code:

  * Import starts at the moment an account was linked, not before. At link
    time auto_balance.reconcile_to_feed made the app's balance the bank's,
    so everything posted earlier is already inside that figure; importing
    it would count it twice. The bank's own posted epoch is compared with
    the link moment, so a transaction posted that morning, before the link,
    stays out.

  * A transaction the bank still calls pending is stored and nothing more.
    The bank's balance excludes it, so an entry for it would put the app
    and the bank at odds until it posted. When it posts - under the same id
    or a new one - the pending row is replaced, not joined.

  * Savings accounts are never imported. A transfer into savings is the
    checking side's expense, and the savings balance itself comes from the
    feed. Only checking and credit-card transactions become entries.

  * Every pull asks for a little history as well as the new days
    (OVERLAP_DAYS), because a bank can post a transaction dated last week
    today. Rows already stored are updated, not duplicated.

  * A posted transaction becomes an entry AT ONCE, in the category the
    guess chose, marked pending so the person can confirm or change it in
    the same modal that asks about forecasts. Remainders are right the
    moment the bank speaks; the person corrects afterwards rather than
    gating. The guess, in order: the merchant memory, then (when switched
    on) Claude, then a forecast entry of exactly this amount nearby, then
    Uncategorized.

  * A guess that names a specific forecast entry turns THAT entry into the
    real one, at the bank's amount and date - the same thing the evening
    prompt's "came through, different amount" does. A guess that only
    names a category writes a new entry and lets it deplete the category's
    forecast the way a typed entry would.

  * A forecast on a bank-fed table dated today or earlier that nothing
    matched is moved to tomorrow on each pull, exactly as a "No" in the
    evening prompt moves it. The bank now answers for those tables, so the
    prompt stops asking about them; this is what keeps an unmatched
    forecast from being counted as spent. Today's move too: the day's
    remainder then shows what the bank has actually reported, and a bill
    that posts later today is matched to its forecast on tomorrow's pull
    just the same - the guess looks a week either side.

Redis-first, like the rest of the app: linked_transactions is written
through bank_redis and the flush persists it. The user is hydrated first
when they are not - background work reads through the same cache the pages
do, and the cache only exists for a hydrated user.

The app is imported inside functions, never at module level: app imports
this module's neighbours, and auto_balance.py:1031 is the precedent for
breaking that cycle at call time.
"""

import json
from datetime import date, datetime, timedelta
from decimal import Decimal
from typing import Any, Dict, List, Optional, Tuple

import payback
from db_connections import get_db_pool
from log_config import get_logger, log_info, log_error, log_warning, log_exception

logger = get_logger(__name__)

TAG = 'BANK_IMPORT'

# How far back each pull looks past the last posted transaction it knows.
# A bank can post a transaction dated several days ago; a week covers what
# has been seen and costs nothing, since the rows already stored are simply
# updated.
OVERLAP_DAYS = 7
# How long a card payment can take to post on the card after it leaves
# checking, and still be counted as on its way (in_transit_payments). No more
# than OVERLAP_DAYS: every pull fetches that far back, so a payment that has
# posted on the card in that time is always among the stored rows.
IN_TRANSIT_DAYS = 7
# The card's own record of a payment can carry an earlier date than the
# checking side's - some issuers date it when it was sent.
IN_TRANSIT_EARLY_DAYS = 3
# The other way round: how long a payment the card has posted waits for the
# checking account to send it (card_first_payments). Until then the card's
# figure is measured as though it had not arrived; after it, the payment was
# made from somewhere else and is recorded on the card (create_entries).
CARD_FIRST_DAYS = 7
# Payments that arrived on a card before this were settled the old way - a
# correction the morning after - and are left as they are.
CARD_FIRST_FROM = '2026-11-14'

# A posted transaction with a new id replaces a stored pending one when the
# account and the amount match and the pending row's date is within this
# window of the posted date: up to five days before (a card hold that took
# the weekend to settle) or one day after (a bank that dates the pending
# row by the day it was noticed, and the posting by the day it happened).
PENDING_MATCH_BACK_DAYS = 5
PENDING_MATCH_FORWARD_DAYS = 1

# A stored pending row the bank no longer reports is dropped once it is this
# many days old. Younger than that it is given the benefit of the doubt - a
# snapshot taken mid-morning may simply not have it yet.
PENDING_GRACE_DAYS = 3

# The kinds of linked account whose transactions become entries.
IMPORTED_KINDS = ('checking', 'credit')

# Forecast entries this close to a transaction's date are offered as what it
# might be, and searched for an exact amount.
CANDIDATE_DAYS = 7

ENTRY_TABLES = {
    'income': 'income_entries',
    'expense': 'expense_entries',
    'c_expense': 'c_expense_entries',
    'c_payment': 'c_payment_entries',
}

# The entry tables that carry a pending flag - the ones the modal lists.
PENDING_TABLES = ('income_entries', 'expense_entries', 'c_expense_entries')

NOTIFICATION_TYPE = 'pending_transactions'


# ------------------------------------------------------------------ helpers

def _iso(value) -> Optional[str]:
    """A date, however the store handed it back, as 'YYYY-MM-DD'."""
    if value is None or value == '':
        return None
    if isinstance(value, (date, datetime)):
        return value.strftime('%Y-%m-%d')
    return str(value)[:10]


def _cents(value) -> Optional[int]:
    """An amount as whole cents, so equality means what a bank means by it."""
    if value is None or value == '':
        return None
    try:
        return int((Decimal(str(value)) * 100).to_integral_value())
    except Exception:
        return None


def _flag(value) -> int:
    return 1 if value in (1, True, '1', 'true', 'True') else 0


def _parse(iso: str) -> date:
    return datetime.strptime(iso, '%Y-%m-%d').date()


def _user_today(user_id: int) -> date:
    from bucket_confirmation import _user_today as f
    return f(user_id)


# ----------------------------------------------------------------- accounts

def importable_accounts(user_id: int) -> Dict[str, Dict[str, Any]]:
    """
    {account_id: row} for the linked accounts whose transactions are wanted:
    active, set to sync, and of a kind that has somewhere to go (checking or
    credit - see the module docstring on savings).
    """
    from bank_redis import _get_all_linked_accounts_raw, linked_account_kind
    out = {}
    for acc in _get_all_linked_accounts_raw(user_id) or []:
        if not _flag(acc.get('is_active', 1)):
            continue
        if not _flag(acc.get('sync_transactions', 1)):
            continue
        if linked_account_kind(acc) not in IMPORTED_KINDS:
            continue
        aid = acc.get('account_id')
        if aid:
            out[str(aid)] = acc
    return out


def link_moments(user_id: int) -> Dict[str, Tuple[int, str]]:
    """
    {account_id: (epoch, 'YYYY-MM-DD')} - when each linked account row was
    created, which is when it was linked. MySQL's own clock, read as an
    epoch so it compares with the bank's posted epoch on equal terms whatever
    the session time zone is.
    """
    out = {}
    try:
        with get_db_pool().get_cursor() as cursor:
            cursor.execute("SELECT account_id, UNIX_TIMESTAMP(created_at), DATE(created_at) "
                           "FROM linked_accounts WHERE user_id = %s", (user_id,))
            for row in cursor.fetchall():
                aid, epoch, day = (row[0], row[1], row[2]) if not isinstance(row, dict) else tuple(row.values())
                if aid and epoch:
                    out[str(aid)] = (int(epoch), _iso(day))
    except Exception as e:
        log_warning(logger, TAG, f'user {user_id}: could not read link moments: {e}')
    return out


def plan_window(accounts: Dict[str, Dict[str, Any]], stored: List[Dict[str, Any]],
                moments: Dict[str, Tuple[int, str]], today: date) -> Tuple[Optional[str], Dict[str, Tuple[int, str]]]:
    """
    (start date for the request, {account_id: (link epoch, link date)}).

    Per account the start is the later of its link date and OVERLAP_DAYS
    before its last posted transaction; the request is made from the
    earliest of those, because the Bridge answers for all accounts at once.
    An account with no link moment on record (a row the flush has not
    written yet) is treated as linked today.
    """
    floors: Dict[str, Tuple[int, str]] = {}
    starts: List[date] = []
    last_posted: Dict[str, str] = {}
    for t in stored:
        if _flag(t.get('pending')):
            continue
        aid = str(t.get('account_id') or '')
        d = _iso(t.get('date'))
        if aid and d and (aid not in last_posted or d > last_posted[aid]):
            last_posted[aid] = d
    now_epoch = int(datetime.now().timestamp())
    for aid in accounts:
        epoch, link_day = moments.get(aid) or (now_epoch, today.strftime('%Y-%m-%d'))
        floors[aid] = (epoch, link_day)
        start = _parse(link_day)
        if aid in last_posted:
            start = max(start, _parse(last_posted[aid]) - timedelta(days=OVERLAP_DAYS))
        starts.append(min(start, today))
    if not starts:
        return None, floors
    return min(starts).strftime('%Y-%m-%d'), floors


# ---------------------------------------------------------------- normalize

def normalize(fetched: List[Dict[str, Any]], accounts: Dict[str, Dict[str, Any]],
              floors: Dict[str, Tuple[int, str]]) -> List[Dict[str, Any]]:
    """
    Provider rows (the normalized shape in providers/base.py) as
    linked_transactions rows, for the accounts wanted, from the link moment
    on. The bank's posted epoch decides when it is known; the date alone when
    it is not.
    """
    out = []
    for t in fetched:
        aid = str(t.get('account_ref') or '')
        if aid not in accounts:
            continue
        txn_date = _iso(t.get('date'))
        if not txn_date or not t.get('provider_txn_id'):
            continue
        amount = t.get('amount')
        if amount is None:
            continue
        transaction_type = t.get('transaction_type') or ('expense' if float(amount) < 0 else 'income')
        # Money arriving on a card - a payment, a refund - is stored but not
        # imported (create_entries passes it by, unless checking has still not
        # sent it CARD_FIRST_DAYS on). The payment reaches the card
        # from the other side: the checking account's feed brings it in as an
        # expense in the card's payment category, and that mirrors onto the
        # card as it does when typed; importing it here too would count it
        # twice. It is kept so the card's balance can be measured fairly
        # while a payment is still on its way (in_transit_payments).
        floor = floors.get(aid)
        if floor:
            epoch, link_day = floor
            posted_at = t.get('posted_at')
            if posted_at is not None:
                if int(posted_at) < epoch:
                    continue
            elif txn_date < link_day:
                continue
        description = (t.get('description') or '').strip()
        out.append({
            'transaction_id': str(t['provider_txn_id']),
            'account_id': aid,
            'amount': abs(float(amount)),
            'date': txn_date,
            'description': description,
            'merchant_name': (t.get('merchant_name') or '').strip() or description,
            'category': t.get('category') or '',
            'pending': 1 if t.get('pending') else 0,
            'transaction_type': transaction_type,
            'provider_created_date': _iso(t.get('provider_created_at')),
        })
    return out


# --------------------------------------------------------- pending / posted

def reconcile_pending(stored: List[Dict[str, Any]], fetched: List[Dict[str, Any]],
                      window_start: Optional[str], today: date) -> Tuple[List[Dict[str, Any]], List[str], Dict[str, int]]:
    """
    Decide what one pull does to the store.

    Returns (upserts, deletes, counts). Pure: nothing is read or written
    here, so the rule can be exercised with hand-built lists.

      1. A fetched row whose id is stored: update it when amount, date,
         description or pending changed. A pending row that posts under the
         same id simply flips pending here.
      2. A fetched POSTED row with an unknown id: if a stored pending row on
         the same account has the same amount to the cent and a date within
         the match window, that pending row is what this is - delete it and
         record its id on the new row as matched_pending_id. Closest date
         wins when several qualify.
      3. A stored pending row the bank no longer reports, dated inside the
         window asked about and older than the grace period: withdrawn -
         delete it.
      4. Everything else fetched is new.
    """
    counts = {'new': 0, 'updated': 0, 'matched': 0, 'removed': 0, 'unchanged': 0}
    upserts: List[Dict[str, Any]] = []
    deletes: List[str] = []

    stored_by_id = {str(t.get('transaction_id')): t for t in stored}
    fetched_ids = {str(f['transaction_id']) for f in fetched}

    # Pending rows the bank is not reporting under their own id any more are
    # the only candidates for having posted under a new one.
    pool = [t for t in stored
            if _flag(t.get('pending')) and str(t.get('transaction_id')) not in fetched_ids]
    taken = set()

    for f in fetched:
        tid = str(f['transaction_id'])
        current = stored_by_id.get(tid)
        if current is not None:
            changed = (
                _cents(current.get('amount')) != _cents(f['amount'])
                or _iso(current.get('date')) != f['date']
                or (current.get('description') or '') != f['description']
                or _flag(current.get('pending')) != f['pending']
            )
            if changed:
                upserts.append(f)
                counts['updated'] += 1
            else:
                counts['unchanged'] += 1
            continue

        if not f['pending']:
            f_date = _parse(f['date'])
            best = None
            best_gap = None
            for p in pool:
                pid = str(p.get('transaction_id'))
                if pid in taken or str(p.get('account_id')) != f['account_id']:
                    continue
                if _cents(p.get('amount')) != _cents(f['amount']):
                    continue
                p_date = _parse(_iso(p.get('date')))
                gap = (f_date - p_date).days
                if gap < -PENDING_MATCH_FORWARD_DAYS or gap > PENDING_MATCH_BACK_DAYS:
                    continue
                if best is None or abs(gap) < best_gap:
                    best, best_gap = p, abs(gap)
            if best is not None:
                pid = str(best.get('transaction_id'))
                taken.add(pid)
                deletes.append(pid)
                f = dict(f, matched_pending_id=pid)
                counts['matched'] += 1
        upserts.append(f)
        counts['new'] += 1

    if window_start:
        cutoff = (today - timedelta(days=PENDING_GRACE_DAYS)).strftime('%Y-%m-%d')
        for p in pool:
            pid = str(p.get('transaction_id'))
            if pid in taken:
                continue
            d = _iso(p.get('date'))
            if d and window_start <= d <= cutoff:
                deletes.append(pid)
                counts['removed'] += 1

    return upserts, deletes, counts


# ------------------------------------------------------------------- store

def store(user_id: int, upserts: List[Dict[str, Any]], deletes: List[str]) -> None:
    """Apply one pull's decisions to linked_transactions, deletes first."""
    from bank_redis import bulk_upsert_linked_transactions, delete_linked_transactions
    if deletes:
        delete_linked_transactions(deletes, user_id)
    if upserts:
        bulk_upsert_linked_transactions(upserts, user_id)


def _ensure_hydrated(user_id: int) -> None:
    """
    The cache the pages read through only exists for a hydrated user, and
    the flush only writes hydrated users. Hydrate synchronously when needed;
    _hydrate_user_data is the thread's target and is safe to call inline.
    """
    import redis_manager
    if not redis_manager.is_user_hydrated(user_id):
        log_info(logger, TAG, f'user {user_id}: hydrating before the pull')
        redis_manager._hydrate_user_data(user_id)
    # add_entry only appends to a key that exists, so a table whose key is
    # missing - never written, or expired - would take a first entry into
    # MySQL and not the cache the pages read. Load it. Not an empty list in
    # its place: for c_payment_entries the flush deletes from MySQL whatever
    # the list lacks.
    for table in ENTRY_TABLES.values():
        if redis_manager.get_table_cache(table, user_id) is None:
            redis_manager.list_for_write(table, user_id)


# ------------------------------------------------------------- the budget

def route(user_id: int, row: Dict[str, Any], account: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """
    Where a posted transaction goes: {'entry_type', 'table',
    'credit_account_id'}. None when it has nowhere to go yet - a card with
    no Blankee account behind it - in which case the row stays unimported
    and is tried again on the next pull.
    """
    from bank_redis import linked_account_kind, get_credit_account_for_linked_account
    kind = linked_account_kind(account)
    outflow = (row.get('transaction_type') == 'expense')
    if kind == 'checking':
        entry_type = 'expense' if outflow else 'income'
        return {'entry_type': entry_type, 'table': ENTRY_TABLES[entry_type], 'credit_account_id': None}
    if kind == 'credit':
        card = get_credit_account_for_linked_account(user_id, str(row.get('account_id')))
        if not card or card.get('id') is None:
            log_warning(logger, TAG, f"user {user_id}: no Blankee card behind linked account "
                                     f"{row.get('account_id')}; transaction {row.get('transaction_id')} waits")
            return None
        # Money in on a card is a payment towards it; money out is a purchase.
        entry_type = 'c_expense' if outflow else 'c_payment'
        return {'entry_type': entry_type, 'table': ENTRY_TABLES[entry_type], 'credit_account_id': int(card['id'])}
    return None


def _category_names(user_id: int, table: str) -> Dict[int, str]:
    from bucket_confirmation import _categories
    return _categories(table, user_id)


def _card_category_ids(user_id: int, credit_account_id: Optional[int]) -> Optional[set]:
    """The c_expense category ids of one card, or None when no card is meant."""
    if credit_account_id is None:
        return None
    import redis_manager
    cats = redis_manager.get_table_cache('c_expense_categories', user_id) or []
    out = set()
    for c in cats:
        try:
            if int(c.get('account_id') or 0) == int(credit_account_id) and c.get('id') is not None:
                out.add(int(c['id']))
        except (TypeError, ValueError):
            continue
    return out


def candidates(user_id: int, table: str, txn_date: str,
               credit_account_id: Optional[int] = None) -> List[Dict[str, Any]]:
    """
    Forecast entries in `table` dated within CANDIDATE_DAYS of the
    transaction, nearest first:
        [{entry_id, category_id, category_name, forecast_amount, forecast_date, gap}]
    For a card, only that card's categories. What the amount guess searches,
    and what the modal offers as "this might be that".
    """
    import redis_manager
    entries = redis_manager.get_table_cache(table, user_id) or []
    names = _category_names(user_id, table)
    allowed = _card_category_ids(user_id, credit_account_id) if table == 'c_expense_entries' else None
    when = _parse(txn_date)
    out = []
    for e in entries:
        if _flag(e.get('is_bucket')) != 1:
            continue
        try:
            amount = float(e.get('amount') or 0)
            cid = int(e.get('category_id'))
        except (TypeError, ValueError):
            continue
        if amount <= 0 or (allowed is not None and cid not in allowed):
            continue
        d = _iso(e.get('date'))
        if not d:
            continue
        gap = abs((_parse(d) - when).days)
        if gap > CANDIDATE_DAYS:
            continue
        try:
            original = float(e.get('original_amount') or 0) or amount
        except (TypeError, ValueError):
            original = amount
        out.append({'entry_id': e.get('id'), 'category_id': cid, 'category_name': names.get(cid, ''),
                    'forecast_amount': amount, 'forecast_date': d, 'gap': gap, 'original_amount': original,
                    # Money back for something else (payback.py): told by its
                    # amount alone, never by being the nearest.
                    'payback': payback.is_payback(e)})
    out.sort(key=lambda c: (c['gap'], c['forecast_date']))
    return out


def _canonical(user_id: int, entry_type: str, category_id: Optional[int]) -> Optional[int]:
    """The user-level category id behind a table-level one (a card's mirror -> the expense category)."""
    if category_id is None:
        return None
    if entry_type != 'c_expense':
        return int(category_id)
    try:
        from app import _canonical_expense_category_id
        return _canonical_expense_category_id(user_id, category_id)
    except Exception:
        return None


RECORD_DAYS = 5


def _record_pick(user_id: int, row: Dict[str, Any], plan: Dict[str, Any],
                 taken: set) -> Optional[Dict[str, Any]]:
    """
    An entry the person already recorded that this transaction is: same
    table (a card's own categories for a card), not a forecast, not one the
    bank brought in, the same amount to the cent, dated within RECORD_DAYS
    of the transaction. The nearest wins. Such a transaction is that entry
    posting, not a new one - a bill confirmed by hand on the 14th and posted
    by the bank on the 16th is one bill. `taken` holds entry ids already
    claimed by another row of this pull.
    """
    import redis_manager
    table, card = plan['table'], plan['credit_account_id']
    when = _iso(row.get('date'))
    if not when:
        return None
    try:
        amount = round(float(row.get('amount') or 0), 2)
    except (TypeError, ValueError):
        return None
    allowed = _card_category_ids(user_id, card) if table == 'c_expense_entries' else None
    day = _parse(when)
    best = None
    for e in redis_manager.get_table_cache(table, user_id) or []:
        if e.get('id') is None or str(e['id']) in taken:
            continue
        if _flag(e.get('is_bucket')) == 1 or _flag(e.get('pending')) == 1 or _flag(e.get('is_auto_adjustment')) == 1:
            continue
        try:
            cid = int(e.get('category_id'))
            if allowed is not None and cid not in allowed:
                continue
            if abs(round(float(e.get('amount') or 0), 2) - amount) > 0.005:
                continue
            d = _iso(e.get('date'))
            gap = abs((_parse(d) - day).days) if d else None
        except (TypeError, ValueError):
            continue
        if gap is None or gap > RECORD_DAYS:
            continue
        if best is None or gap < best[0]:
            best = (gap, e)
    return best[1] if best else None


def absorb_record(user_id: int, row: Dict[str, Any], plan: Dict[str, Any],
                  record: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """
    The transaction is `record` posting: the entry moves to the bank's day
    (the amount already agrees), waits in the modal like any bank row, and
    the linked row points at it. Nothing is depleted - the record did that
    when it was made - so there is nothing to hand back if the category is
    changed later.
    """
    from redis_crud import update_entry
    entry_type, table = plan['entry_type'], plan['table']
    when = _iso(row['date'])
    old_day = _iso(record.get('date'))
    amount = float(record.get('amount') or 0)
    cid = int(record['category_id'])
    if not update_entry(table, record['id'], {'date': when, 'pending': 1, 'auto_confirmed': 0}, user_id):
        return None
    if old_day and old_day != when and entry_type == 'expense':
        # A payment towards a card moves with its expense (see app._shift_payment_in_redis).
        try:
            import redis_manager
            from app import _shift_payment_in_redis
            cat = next((c for c in (redis_manager.get_table_cache('expense_categories', user_id) or [])
                        if c.get('id') is not None and int(c['id']) == cid), None)
            if cat and _flag(cat.get('is_credit_account')) and cat.get('credit_account_id'):
                _shift_payment_in_redis(user_id, int(cat['credit_account_id']), old_day, when, amount, amount)
        except Exception as e:
            log_warning(logger, TAG, f'user {user_id}: could not move the card payment with the record: {e}')
    names = _category_names(user_id, table)
    now = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    return {'transaction_id': row['transaction_id'], 'imported_entry_type': entry_type, 'imported_at': now,
            'imported_to_entry_id': int(record['id']), 'depleted_bucket': None,
            'custom_category_suggestion': names.get(cid), 'custom_category_id': _canonical(user_id, entry_type, cid),
            'custom_category_type': 'incoming' if entry_type == 'income' else 'outgoing',
            'custom_category_confidence': 'record', 'custom_suggestion_at': now}


def _memory_pick(user_id: int, row: Dict[str, Any], plan: Dict[str, Any]) -> Optional[int]:
    """The canonical category the merchant memory holds for this row, or None."""
    from redis_crud import lookup_category_memory
    entry_type, card = plan['entry_type'], plan['credit_account_id']
    direction = 'incoming' if entry_type == 'income' else 'outgoing'
    account_type = 'CREDIT' if card is not None else 'DEPOSITORY'
    seen = set()
    for key in (row.get('description'), row.get('merchant_name')):
        if not key or key in seen:
            continue
        seen.add(key)
        m = lookup_category_memory(user_id, description=key, category_type=direction, account_type=account_type)
        if m and m.get('category_id'):
            return int(m['category_id'])
    return None


def _interest_statement(user_id: int, table: str, category_id: Optional[int], when: Any) -> Optional[str]:
    """
    For an entry going into a card's Interest Charge category: the statement
    date it is the charge for - the card's statement day nearest the day it
    posted, before or after. None for any other category.

    The balance walk keys a real interest charge to its statement by
    original_date (or, without one, the day it sits on), and a statement with
    a real charge is not projected again (update_daily_ca_totals). A bank that
    posts the charge a day after the statement closes would otherwise leave
    that statement unanswered, and the card would carry the real charge and
    the projected one.

    Nearest, not "on or before": banks post on either side of the closing
    day. On BA-01 (2026-11-19) a card closing on the 20th posted its charge
    on the 19th; on or before filed it under the previous month's statement,
    which already had its charge, and November was projected a second time.
    Statements are a month apart and a charge posts within days of its own,
    so the nearest one is never in doubt; a tie goes to the earlier.
    """
    if table != 'c_expense_entries' or category_id is None:
        return None
    import redis_manager
    cats = redis_manager.get_table_cache('c_expense_categories', user_id) or []
    cat = next((c for c in cats if str(c.get('id')) == str(category_id)), None)
    if not cat or not _flag(cat.get('is_interest')):
        return None
    day = _parse(when)
    accounts = redis_manager.get_table_cache('credit_accounts', user_id) or []
    account = next((a for a in accounts if str(a.get('id')) == str(cat.get('account_id'))), None)
    setting = (account or {}).get('statement_day')
    if day is None or not setting:
        return None
    try:
        from app import _previous_cycle_date_before, _next_cycle_date_after
        before = _previous_cycle_date_before(setting, day + timedelta(days=1))
        after = _next_cycle_date_after(setting, day)
        statement = before
        if after is not None and (before is None or (after - day) < (day - before)):
            statement = after
    except Exception as e:
        log_warning(logger, TAG, f'user {user_id}: no statement date for an interest charge on {when}: {e}')
        return None
    return statement.isoformat() if statement else None


def _category_options(user_id: int, table: str, credit_account_id: Optional[int]) -> List[Dict[str, Any]]:
    """
    [{'id', 'name', <icon flags>}] a row on `table` may be sorted into: the
    direction's categories, or a card's own. Hidden categories, bundles and
    the starting balance are nobody's to choose - the same set every category
    picker in the app offers. The flags are what the picker draws its icons
    from.

    A card's Interest Charge is offered for that card's own rows, unlike the
    other pickers: the charge the bank posts is the real figure for the one
    the card projects, and confirming it there is what answers that
    statement (_interest_statement). Everywhere else interest is projected,
    not typed.
    """
    import redis_manager
    from bucket_confirmation import ENTRY_TABLES as CATEGORY_TABLES
    cats = redis_manager.get_table_cache(CATEGORY_TABLES[table], user_id) or []
    allowed = _card_category_ids(user_id, credit_account_id) if table == 'c_expense_entries' else None
    out = []
    for c in cats:
        try:
            cid = int(c['id'])
        except (TypeError, ValueError, KeyError):
            continue
        if _flag(c.get('hidden')) or _flag(c.get('is_bundle')):
            continue
        if _flag(c.get('is_interest')) and table != 'c_expense_entries':
            continue
        if (c.get('name') or '') == 'Starting Balance':
            continue
        if allowed is not None and cid not in allowed:
            continue
        out.append({'id': cid, 'name': c.get('name') or '',
                    'is_recurring': _flag(c.get('is_recurring')),
                    'is_credit_account': _flag(c.get('is_credit_account')),
                    'is_savings': _flag(c.get('is_savings')),
                    'is_auto_adjustment': _flag(c.get('is_auto_adjustment')),
                    'is_interest': _flag(c.get('is_interest'))})
    return out


def _claude_picks(user_id: int, todo: List[Tuple[Dict[str, Any], Dict[str, Any], Optional[int]]]) -> Dict[str, Dict[str, Any]]:
    """
    Claude's answer for every row the memory had none for, one request per
    pull (per set of categories - a card's rows are asked against the
    card's categories). {transaction_id: {'category_id', 'canonical_id',
    'name', 'confidence'}}. Empty when the feature is off for this user.

    What leaves the server: each row's description, amount and direction,
    and the names of the categories. Nothing else.
    """
    from providers import get_enrichment_provider
    provider = get_enrichment_provider()
    if getattr(provider, 'name', '') != 'claude' or not hasattr(provider, 'suggest_categories_batch'):
        return {}
    asks = [(row, plan) for row, plan, mem, rec in todo if mem is None and rec is None and plan['entry_type'] != 'c_payment']
    if not asks:
        return {}
    try:
        if not provider.is_active(user_id):
            log_info(logger, TAG, f'user {user_id}: AI categorisation is off; {len(asks)} row(s) left to the other guesses')
            return {}
    except Exception as e:
        log_warning(logger, TAG, f'user {user_id}: could not tell whether AI is on: {e}')
        return {}

    groups: Dict[Tuple[str, Optional[int]], List[Tuple[Dict[str, Any], Dict[str, Any]]]] = {}
    for row, plan in asks:
        key = ('card', plan['credit_account_id']) if plan['table'] == 'c_expense_entries' else ('cash', None)
        groups.setdefault(key, []).append((row, plan))

    out: Dict[str, Dict[str, Any]] = {}
    for (kind, card_id), members in groups.items():
        if kind == 'card':
            options = {'outgoing': _category_options(user_id, 'c_expense_entries', card_id), 'incoming': []}
        else:
            options = {'outgoing': _category_options(user_id, 'expense_entries', None),
                       'incoming': _category_options(user_id, 'income_entries', None)}
        # Uncategorized is where a row goes when nobody has an answer, so it is
        # not an answer to offer. Listed, Claude picked it - with high
        # confidence - for anything the person's categories did not cover,
        # and the row then said "Claude's guess" for what was really no guess.
        options = {d: [o for o in lst if (o.get('name') or '').strip().lower() != 'uncategorized']
                   for d, lst in options.items()}
        items = []
        for i, (row, plan) in enumerate(members):
            items.append({'i': i,
                          'direction': 'incoming' if plan['entry_type'] == 'income' else 'outgoing',
                          'amount': float(row.get('amount') or 0),
                          'description': row.get('description') or row.get('merchant_name') or ''})
        try:
            answers = provider.suggest_categories_batch(user_id, items, options) or {}
        except Exception as e:
            log_exception(logger, TAG, f'user {user_id}: Claude categorisation failed: {e}')
            continue
        for i, a in answers.items():
            try:
                row, plan = members[int(i)]
            except (IndexError, ValueError, TypeError):
                continue
            out[str(row.get('transaction_id'))] = {
                'category_id': int(a['category_id']),
                'canonical_id': _canonical(user_id, plan['entry_type'], int(a['category_id'])),
                'name': a.get('category_name') or '',
                'confidence': a.get('confidence') or 'medium',
            }
    return out


def guess(user_id: int, row: Dict[str, Any], plan: Dict[str, Any], cands: List[Dict[str, Any]],
          mem: Optional[int] = None, ai: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """
    What a posted transaction is, and why:
        {'category_id', 'canonical_id', 'name', 'confidence', 'forecast'}
    category_id is what the entry table takes (a card's own category for a
    card); canonical_id the user-level one for the memory columns; forecast
    the candidate this IS when the guess named one, else None.

    In order: the merchant memory (mem, looked up beforehand); Claude's
    answer (ai, asked beforehand in one batch); a forecast nearby of exactly
    this amount; Uncategorized, with no confidence at all.

    A category with a forecast nearby makes that forecast the entry - but
    only when the forecast is a bill, a wage or a one-off, something one
    payment settles. An allowance is money for a period, and one purchase
    does not fulfil it; that guess writes an entry and lets it deplete the
    allowance the way a typed one would.
    """
    from redis_crud import resolve_suggestion_for_entry, get_uncategorized_category_id
    from bucket_confirmation import _wage_bill_map
    entry_type, table, card = plan['entry_type'], plan['table'], plan['credit_account_id']
    names = _category_names(user_id, table)
    settled_in_one = _wage_bill_map(table, user_id)

    def fulfilled(cid: int) -> Optional[Dict[str, Any]]:
        if not settled_in_one.get(cid, 1):
            return None
        return next((c for c in cands if c['category_id'] == cid and not c.get('payback')), None)

    if mem is not None:
        cid = resolve_suggestion_for_entry(user_id, entry_type, card, mem)
        if cid:
            return {'category_id': int(cid), 'canonical_id': mem, 'name': names.get(int(cid), ''),
                    'confidence': 'memory', 'forecast': fulfilled(int(cid))}

    if ai and ai.get('category_id') in names:
        cid = int(ai['category_id'])
        return {'category_id': cid, 'canonical_id': ai.get('canonical_id'), 'name': names.get(cid, ''),
                'confidence': ai.get('confidence') or 'medium', 'forecast': fulfilled(cid)}

    cents = _cents(row.get('amount'))
    for c in cands:
        if _cents(c['forecast_amount']) == cents and (c.get('payback') or settled_in_one.get(c['category_id'], 1)):
            return {'category_id': c['category_id'], 'canonical_id': _canonical(user_id, entry_type, c['category_id']),
                    'name': c['category_name'], 'confidence': 'amount', 'forecast': c}

    unc = get_uncategorized_category_id(user_id, entry_type, account_id=card)
    return {'category_id': int(unc) if unc else None, 'canonical_id': _canonical(user_id, entry_type, unc),
            'name': names.get(int(unc), 'Uncategorized') if unc else 'Uncategorized',
            'confidence': None, 'forecast': None}


def _snapshot(table: str, entry: Dict[str, Any]) -> Dict[str, Any]:
    """Enough of a forecast entry to put it back later."""
    return {
        'table': table,
        'entry_id': entry.get('id'),
        'category_id': entry.get('category_id'),
        'date': _iso(entry.get('date')),
        'original_date': _iso(entry.get('original_date')),
        'amount': float(entry.get('amount') or 0),
        'original_amount': (float(entry['original_amount']) if entry.get('original_amount') is not None else None),
        'recurring_id': entry.get('recurring_id'),
        'payback_of': entry.get('payback_of'),
        'payback_entry': entry.get('payback_entry'),
    }


def apply_guess(user_id: int, row: Dict[str, Any], plan: Dict[str, Any],
                g: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """
    Write the entry the guess describes and say how the linked row should
    record it. None when nothing could be written (the row stays unimported
    and is tried again).

    A card payment is written confirmed: there is no category to ask about.
    Everything else is written pending, for the modal.
    """
    from redis_crud import add_entry, update_entry
    entry_type, table, card = plan['entry_type'], plan['table'], plan['credit_account_id']
    amount = float(row['amount'])
    when = _iso(row['date'])
    now = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    mark = {'transaction_id': row['transaction_id'], 'imported_entry_type': entry_type, 'imported_at': now}

    if entry_type == 'c_payment':
        # Only a payment checking never sent reaches here (create_entries):
        # it is recorded on the card, and stands for the payment forecast
        # checking was going to make.
        eid = add_entry(table, {'account_id': card, 'date': when, 'amount': amount, 'recurring_id': None,
                                'processed': 1, 'auto_confirmed': 0, 'is_auto_adjustment': 0}, user_id)
        if not eid:
            return None
        try:
            _settle_card_first_forecast(user_id, card, row)
        except Exception as e:
            log_exception(logger, TAG, f'user {user_id}: settling the payment forecast for card {card} failed: {e}')
        return dict(mark, imported_to_entry_id=int(eid))

    if g.get('category_id') is None:
        log_warning(logger, TAG, f"user {user_id}: no category at all for {table}; transaction "
                                 f"{row.get('transaction_id')} waits")
        return None
    cid = int(g['category_id'])
    direction = 'incoming' if entry_type == 'income' else 'outgoing'
    suggestion = {
        'custom_category_suggestion': g.get('name'),
        'custom_category_id': g.get('canonical_id'),
        'custom_category_type': direction,
        'custom_category_confidence': g.get('confidence'),
        'custom_suggestion_at': now if g.get('confidence') else None,
    }

    forecast = g.get('forecast')
    if entry_type == 'income':
        # Money back for a shared bill or charge, one or several at once with
        # the category's own, is told by the amount (payback.settles).
        pays = payback.settles(user_id, cid, amount, when)
        if len(pays) > 1:
            import bank_split
            parts, _ = bank_split.file_together(user_id, plan, cid, when, amount, pays, 1)
            if parts:
                return dict(mark, imported_to_entry_id=int(parts[0]['entry_id']),
                            depleted_bucket=parts[0]['depleted_bucket'],
                            split_parts=parts if len(parts) > 1 else None, **suggestion)
        elif pays:
            forecast = {'entry_id': pays[0]['id']}
    if forecast and forecast.get('entry_id') is not None:
        # The forecast becomes the record, at the bank's figure and on the
        # bank's day - what the evening prompt's "came through, different
        # amount" does, then dated when the money actually moved.
        import redis_manager
        from bucket_confirmation import resolve
        entries = redis_manager.get_table_cache(table, user_id) or []
        target = next((e for e in entries if str(e.get('id')) == str(forecast['entry_id'])), None)
        if target is None:
            return None
        snapshot = _snapshot(table, target)
        ok, msg, change = resolve(user_id, table, forecast['entry_id'], 'came_through_amount', amount)
        if not ok or change is None:
            log_warning(logger, TAG, f"user {user_id}: forecast {forecast['entry_id']} could not be taken: {msg}")
            return None
        update_entry(table, forecast['entry_id'], {'date': when, 'pending': 1, 'auto_confirmed': 0,
                                                   'original_date': (_interest_statement(user_id, table, cid, when)
                                                                     or _owed_period(user_id, table, target, when))},
                     user_id)
        _sync_mirror_payment(user_id, entry_type, cid, when, snapshot.get('date'))
        return dict(mark, imported_to_entry_id=int(forecast['entry_id']), depleted_bucket=snapshot, **suggestion)

    # A category, not a particular forecast: a new entry, depleting the
    # category's forecast the way a typed entry does (a bill's due
    # occurrence in full, an allowance by the amount).
    from bucket_utils import find_next_bucket_for_category, process_manual_entry_with_bucket
    snapshot = None
    try:
        bucket = find_next_bucket_for_category(table, cid, user_id, as_of=_parse(when), amount=amount)
        if bucket:
            snapshot = _snapshot(table, bucket)
    except Exception as e:
        log_warning(logger, TAG, f'user {user_id}: could not look ahead at the forecast for {table}/{cid}: {e}')
    owed = None
    try:
        owed = _owed_period(user_id, table, bucket, when) if snapshot else None
    except Exception as e:
        log_warning(logger, TAG, f'user {user_id}: could not tell which period {table}/{cid} was owed for: {e}')
    data = {'category_id': cid, 'date': when,
            'original_date': _interest_statement(user_id, table, cid, when) or owed,
            'amount': amount, 'recurring_id': None,
            'is_bucket': 0, 'original_amount': None, 'processed': 1, 'auto_confirmed': 0,
            'is_auto_adjustment': 0, 'pending': 1}
    if table != 'income_entries':
        data['bundle_item_id'] = None
    elif snapshot and payback.is_payback(snapshot):
        # Money that came back for a shared bill keeps saying so (payback.py):
        # the day view labels it, and Summary leaves it out of the category's
        # own periods.
        data['payback_of'], data['payback_entry'] = snapshot['payback_of'], snapshot['payback_entry']
    eid = add_entry(table, data, user_id)
    if not eid:
        return None
    try:
        process_manual_entry_with_bucket(table, cid, when, Decimal(str(amount)), user_id, as_of=_parse(when))
    except Exception as e:
        log_exception(logger, TAG, f'user {user_id}: depleting the forecast for {table}/{cid} failed: {e}')
    _sync_mirror_payment(user_id, entry_type, cid, when, snapshot.get('date') if snapshot else None)
    return dict(mark, imported_to_entry_id=int(eid), depleted_bucket=snapshot, **suggestion)


def _sync_mirror_payment(user_id: int, entry_type: str, category_id: int, *dates: Optional[str]) -> None:
    """
    An expense in a card's mirror category ("Payment to Visa") is a payment
    towards that card, held on the card side as a c_payment on the same day.
    The card's own feed does not bring payments in (see normalize), so this
    is the only place an imported payment reaches the card.

    The mirror is set to what the budget holds for that day, not added to.
    A payment the person had already forecast has a mirror standing for it
    before the bank ever sees the money: on BA-01 a 79.99 forecast met its
    own transaction, the forecast was consumed on the budget side and the
    card was paid twice - 159.98 - and the card went 79.99 into credit. The
    day the forecast sat on is synced too, since a transaction on a later
    day consumes a forecast that stays where it was.
    """
    if entry_type != 'expense':
        return
    import redis_manager
    cat = next((c for c in (redis_manager.get_table_cache('expense_categories', user_id) or [])
                if c.get('id') is not None and int(c['id']) == int(category_id)), None)
    if not cat or not _flag(cat.get('is_credit_account')) or not cat.get('credit_account_id'):
        return
    account_id = int(cat['credit_account_id'])
    try:
        from app import _update_payment_entry_in_redis, _delete_payment_entry_in_redis
        rows = redis_manager.get_table_cache('expense_entries', user_id) or []
        for when in {str(d)[:10] for d in dates if d}:
            total = round(sum(float(e.get('amount') or 0) for e in rows
                              if int(e.get('category_id') or 0) == int(category_id)
                              and str(e.get('date'))[:10] == when), 2)
            if total > 0:
                _update_payment_entry_in_redis(user_id, account_id, when, total)
            else:
                _delete_payment_entry_in_redis(user_id, account_id, _parse(when), _parse(when))
    except Exception as e:
        log_warning(logger, TAG, f'user {user_id}: could not record the card payment for category {category_id}: {e}')


def create_entries(user_id: int) -> Dict[str, Any]:
    """
    Every posted, unimported transaction becomes an entry. Returns
    {'imported', 'skipped', 'cards', 'earliest'} - cards says whether a
    card's figures moved, earliest is the first day the totals changed on.
    """
    from bank_redis import get_linked_transactions, bulk_upsert_linked_transactions
    accounts = importable_accounts(user_id)
    stored = list(get_linked_transactions(user_id) or [])
    updates: List[Dict[str, Any]] = []
    earliest = None
    cards = False
    skipped = 0
    # Two passes: what each row is and what the memory says, then one
    # request to Claude for the rows the memory had nothing for, then the
    # writing. Asking per row would be a request per transaction.
    todo: List[Tuple[Dict[str, Any], Dict[str, Any], Optional[int], Optional[Dict[str, Any]]]] = []
    # A split row stands for several entries, and none of them is free to be
    # claimed by another row.
    import bank_split
    taken: set = {str(i) for r in stored for i in bank_split.entry_ids(r)}
    from bank_redis import linked_account_kind
    # Money arriving on a card stays out of the budget - see normalize - unless
    # checking has not sent it CARD_FIRST_DAYS on: then it came from somewhere
    # else, and is recorded on the card as a payment.
    today = _user_today(user_id)
    due_before = (today - timedelta(days=CARD_FIRST_DAYS)).isoformat()
    from_elsewhere = {str(t.get('transaction_id'))
                      for rows in unsent_card_payments(user_id, _card_links(user_id, accounts), None,
                                                       today.isoformat()).values()
                      for t in rows if (_iso(t.get('date')) or '') <= due_before}
    for row in stored:
        if _flag(row.get('pending')) or row.get('imported_to_entry_id'):
            continue
        acc = accounts.get(str(row.get('account_id')))
        if not acc:
            continue
        if (linked_account_kind(acc) == 'credit' and row.get('transaction_type') != 'expense'
                and str(row.get('transaction_id')) not in from_elsewhere):
            continue
        plan = route(user_id, row, acc)
        if not plan:
            skipped += 1
            continue
        # First: is this an entry the person already recorded? Then no guess
        # is needed and nothing new is written.
        rec = None if plan['entry_type'] == 'c_payment' else _record_pick(user_id, row, plan, taken)
        if rec is not None:
            taken.add(str(rec['id']))
        mem = None if (rec is not None or plan['entry_type'] == 'c_payment') else _memory_pick(user_id, row, plan)
        todo.append((row, plan, mem, rec))
    picks = _claude_picks(user_id, todo)
    for row, plan, mem, rec in todo:
        when = _iso(row.get('date'))
        split_lines: List[int] = []
        if rec is not None:
            update = absorb_record(user_id, dict(row, date=when), plan, rec)
        else:
            update = None
            g: Dict[str, Any] = {}
            if plan['entry_type'] != 'c_payment':
                # A merchant whose charge was split last time is split again,
                # where its forecasts say how. One that is exactly a single
                # bill of the split is that bill, paid on its own.
                proposal = bank_split.propose(user_id, dict(row, date=when), plan)
                if proposal and proposal['apply']:
                    update = bank_split.apply_on_arrival(user_id, dict(row, date=when), plan, proposal, taken)
                    if update:
                        split_lines = [int(l['category_id']) for l in proposal['lines']]
                if not update:
                    cands = candidates(user_id, plan['table'], when, plan['credit_account_id'])
                    alone = proposal and proposal.get('single')
                    if alone:
                        mem = None
                        cands = [c for c in cands if c['category_id'] == alone] or cands
                    g = guess(user_id, row, plan, cands, mem=mem,
                              ai=None if alone else picks.get(str(row.get('transaction_id'))))
            if not update:
                update = apply_guess(user_id, dict(row, date=when), plan, g)
        if not update:
            skipped += 1
            continue
        updates.append(update)
        cards = cards or plan['credit_account_id'] is not None
        # An interest charge answers its statement, which may be a day or two
        # before it posted; the recalculation has to start there for the
        # projected charge on that statement to go (_interest_statement).
        first = when
        if rec is None:
            for cid in split_lines or [g.get('category_id')]:
                statement = _interest_statement(user_id, plan['table'], cid, when)
                if statement and statement < first:
                    first = statement
            # A part that is a payment towards a card moves that card too.
            cards = cards or bool(split_lines and bank_split._touches_card(user_id, plan, split_lines))
        earliest = first if earliest is None or first < earliest else earliest
    if updates:
        bulk_upsert_linked_transactions(updates, user_id)
    return {'imported': len(updates), 'skipped': skipped, 'cards': cards, 'earliest': earliest}


def last_sync_date(user_id: int) -> Optional[str]:
    """
    The last day the bank has spoken for: the date of the latest posted
    transaction it has reported. None before the first one.

    Not the day of the last pull. A pull at six in the morning that brings
    back transactions dated yesterday has heard nothing about today, and
    locking today on the strength of it took the day away from the person
    while the bank had not spoken for it. The bank's own dates are the only
    days it has vouched for.
    """
    try:
        from bank_redis import get_last_linked_transaction_date
        return get_last_linked_transaction_date(user_id)
    except Exception as e:
        log_warning(logger, TAG, f'user {user_id}: could not read the last sync date: {e}')
        return None


def locked_day(user_id: int, entry_type: str, category_id, when) -> bool:
    """
    Whether a day on this account is the bank's rather than the person's:
    any day up to the last sync, on the current account when a checking
    account is linked, or on a card that is. Those days are filled from
    the feed; an entry typed there would be counted again when the bank
    posts it. Days since the last sync are still the person's - the bank
    has not spoken for them yet - and so are the forecasts ahead.
    """
    try:
        d = _iso(when)
        synced = last_sync_date(user_id)
        if not d or not synced or d > synced:
            return False
        from bank_redis import get_user_linked_account_flags
        flags = get_user_linked_account_flags(user_id) or {}
        if entry_type in ('income', 'expense'):
            return bool(flags.get('has_checking'))
        if entry_type == 'ca':
            linked = {int(i) for i in (flags.get('linked_credit_ids') or [])}
            if not linked or category_id is None:
                return False
            import redis_manager
            for c in redis_manager.get_table_cache('c_expense_categories', user_id) or []:
                if c.get('id') is not None and int(c['id']) == int(category_id):
                    return int(c.get('account_id') or 0) in linked
        return False
    except Exception as e:
        log_warning(logger, TAG, f'user {user_id}: could not tell whether {when} is locked: {e}')
        return False


LOCKED_MESSAGE = 'Days up to the last bank sync on a linked account come from the bank; the feed has filled them in.'


def fed_tables(user_id: int) -> Dict[str, Optional[set]]:
    """
    {table: category ids, or None for all of them} for the entry tables a
    bank feed now answers for: income and expense when a checking account
    is linked, and a linked card's own categories.
    """
    from bank_redis import get_user_linked_account_flags
    flags = get_user_linked_account_flags(user_id)
    out: Dict[str, Optional[set]] = {}
    if flags.get('has_checking'):
        out['income_entries'] = None
        out['expense_entries'] = None
    allowed = set()
    for cid in flags.get('linked_credit_ids') or []:
        allowed |= _card_category_ids(user_id, int(cid)) or set()
    if allowed:
        out['c_expense_entries'] = allowed
    return out


def _defer_day(user_id: int) -> str:
    """
    Where a bank-fed forecast goes when it is put off: the day after the
    last day the bank has reported, which is the first day that is still
    the person's. Tomorrow before the first posted transaction.
    """
    synced = last_sync_date(user_id)
    if synced:
        return (_parse(synced) + timedelta(days=1)).isoformat()
    return (_user_today(user_id) + timedelta(days=1)).isoformat()


def _is_allowance(user_id: int, table: str, entry: Dict[str, Any]) -> bool:
    """
    Whether a forecast is an allowance (or, for income, variable): spent
    down over its period rather than settled once. Only a recurring one - a
    one-off planned purchase has no period to be spent down in, and is a
    single obligation like a bill.
    """
    if entry.get('recurring_id') is None:
        return False
    from bucket_utils import _get_wage_bill_for_category
    try:
        return int(_get_wage_bill_for_category(table, int(entry.get('category_id')), user_id) or 0) == 0
    except Exception:
        return False


def _owed_period(user_id: int, table: str, forecast: Optional[Dict[str, Any]], when: str) -> Optional[str]:
    """
    For Variable income paid after its day: the period it was owed for, so the
    entry counts there (original_date) and not in the period the money
    happened to land in. On BA-01 a Nov 12 payment that arrived on the 16th
    showed on Summary as December's (2026-12-09). None for anything else.

    Money coming back for a shared bill keeps the occurrence it was for, early
    or late: that is how the bill, charged afterwards, knows its half has come.
    """
    if table == 'income_entries' and forecast and forecast.get('payback_of'):
        return _iso(forecast.get('original_date')) or _iso(forecast.get('date'))
    if table != 'income_entries' or not forecast or not _is_allowance(user_id, table, forecast):
        return None
    period = _iso(forecast.get('original_date')) or _iso(forecast.get('date'))
    return period if period and period < str(when)[:10] else None


def defer_unmatched(user_id: int) -> Tuple[int, int, Optional[str]]:
    """
    Settle every forecast on a bank-fed table dated on or before the last
    day the bank has reported. The bank has spoken for those days, so
    whatever it did not bring in did not happen then:

    - A bill, a wage, a one-off purchase: not yet. Moved to the day after
      the last transaction (_defer_day) - the first day still open - where
      it waits for the bank, as "No, ask me tomorrow" does and through the
      same code.
    - An allowance: its period is over. Everything spent in it has come in
      and been drawn from it, and what is left was not spent, so it is
      released. Deferring it kept planning to spend money the person had
      kept, and moved a week's groceries into the next week.
    - Variable income nothing has come in against: late, not smaller. It is
      moved like a bill until the next one is due, and released only then
      (bucket_utils.income_still_owed).

    Days after the last transaction are left alone: the bank has not
    spoken for them yet. Returns (moved, released, earliest date any of
    them sat on), the last so the totals can be recomputed from there.
    """
    import redis_manager
    from bucket_confirmation import resolve
    from bucket_utils import income_still_owed
    cutoff = last_sync_date(user_id) or _user_today(user_id).isoformat()
    defer_to = _defer_day(user_id)
    moved = released = 0
    earliest = None
    for table, allowed in fed_tables(user_id).items():
        entries = redis_manager.get_table_cache(table, user_id) or []
        due = []
        for e in entries:
            if _flag(e.get('is_bucket')) != 1:
                continue
            try:
                amount = float(e.get('amount') or 0)
                cid = int(e.get('category_id'))
            except (TypeError, ValueError):
                continue
            if amount <= 0 or (allowed is not None and cid not in allowed):
                continue
            d = _iso(e.get('date'))
            if d and d <= cutoff:
                release = _is_allowance(user_id, table, e)
                if release and table == 'income_entries':
                    try:
                        release = not income_still_owed(user_id, cid, e, cutoff, entries)
                    except Exception as ex:
                        log_warning(logger, TAG, f'user {user_id}: could not tell whether income {e.get("id")} '
                                                 f'is still owed: {ex}')
                due.append((e.get('id'), d, release))
        for eid, d, allowance in due:
            if allowance:
                ok, msg, change = resolve(user_id, table, eid, 'skip')
                if ok and change:
                    released += 1
            else:
                ok, msg, change = resolve(user_id, table, eid, 'defer', defer_to=defer_to)
                if ok and change:
                    moved += 1
            if ok and change:
                earliest = d if earliest is None or d < earliest else earliest
    return moved, released, earliest


def recalc(user_id: int, since: Optional[str], cards: bool) -> None:
    """The totals, from the first day that changed; the cards' too when one moved."""
    from app import app, _recalc_totals_remainders, _recalc_ca_daily_balance
    start = _parse(since) if since else None
    with app.app_context():
        _recalc_totals_remainders(user_id, start)
        if cards:
            _recalc_ca_daily_balance(user_id, start)


# ---------------------------------------------------------------- the modal

def _source(confidence: Optional[str]) -> Optional[str]:
    """Where a guess came from, for the row's small tag."""
    return {'memory': 'memory', 'amount': 'amount', 'record': 'record',
            'high': 'claude', 'medium': 'claude', 'low': 'claude'}.get(confidence or '')


def _choices(user_id: int, table: str, txn_date: str, credit_account_id: Optional[int]) -> List[Dict[str, Any]]:
    """
    What the modal offers for one bank row: the direction's categories (a
    card's own, for a card), each carrying the forecast it would consume
    when one sits within CANDIDATE_DAYS - so the list reads as "this might
    be that" rather than as bare names.
    """
    nearby: Dict[int, Dict[str, Any]] = {}
    for c in candidates(user_id, table, txn_date, credit_account_id):
        if c.get('payback'):
            continue
        nearby.setdefault(c['category_id'], {'amount': c['forecast_amount'], 'date': c['forecast_date'],
                                             'original': c.get('original_amount') or c['forecast_amount']})
    out = [dict(o, category_id=o['id'], forecast=nearby.get(o['id']))
           for o in _category_options(user_id, table, credit_account_id)]
    out.sort(key=lambda o: o['name'].lower())
    return out


def _paybacks_for(user_id: int, table: str, snap: Optional[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """What comes back for the bill a charge paid, for its confirmation (payback.py)."""
    if table != 'expense_entries' or not snap:
        return []
    try:
        return payback.for_bill(user_id, snap)
    except Exception as e:
        log_warning(logger, TAG, f'user {user_id}: could not read what comes back: {e}')
        return []


def _back_for(user_id: int, entry_type: str, entry_id: Any) -> List[Dict[str, Any]]:
    """What was set to come back for this charge itself, and what has (payback.py)."""
    try:
        return payback.lines_for(user_id, entry_type, entry_id, plan=False)
    except Exception as e:
        log_warning(logger, TAG, f'user {user_id}: could not read what comes back for {entry_id}: {e}')
        return []


def pending_bank_items(user_id: int) -> List[Dict[str, Any]]:
    """
    The imported entries still waiting for the person, as the modal shows
    them, newest first. Each carries the guess and where it came from, the
    forecast it consumed when it consumed one, and the choices on offer.
    """
    import redis_manager
    from bank_redis import get_linked_transactions, _get_all_linked_accounts_raw
    import bank_split
    rows = get_linked_transactions(user_id) or []
    # A split row is asked about once, at its first part.
    linked: Dict[Tuple[str, str], Dict[str, Any]] = {}
    for t in rows:
        if t.get('imported_to_entry_id') and t.get('imported_entry_type'):
            linked[(str(t['imported_entry_type']), str(t['imported_to_entry_id']))] = t
    accounts = {str(a.get('account_id')): a for a in (_get_all_linked_accounts_raw(user_id) or [])}
    cards = {int(a['id']): a.get('name') or '' for a in (redis_manager.get_table_cache('credit_accounts', user_id) or [])
             if a.get('id') is not None}
    card_of = {}
    for c in redis_manager.get_table_cache('c_expense_categories', user_id) or []:
        if c.get('id') is not None:
            card_of[int(c['id'])] = int(c.get('account_id') or 0)
    items = []
    for entry_type, table in ENTRY_TABLES.items():
        if table not in PENDING_TABLES:
            continue
        names = _category_names(user_id, table)
        for e in redis_manager.get_table_cache(table, user_id) or []:
            if not _flag(e.get('pending')):
                continue
            t = linked.get((entry_type, str(e.get('id'))))
            if not t:
                continue
            acc = accounts.get(str(t.get('account_id'))) or {}
            cid = int(e['category_id']) if e.get('category_id') is not None else None
            card_id = card_of.get(cid) if table == 'c_expense_entries' else None
            snap = t.get('depleted_bucket')
            if isinstance(snap, str):
                try:
                    snap = json.loads(snap)
                except ValueError:
                    snap = None
            when = _iso(e.get('date'))
            split = bank_split.describe(user_id, t, table) if bank_split.parts_of(t) else []
            if split:
                snap = None
            items.append({
                'kind': 'bank',
                'split': split,
                'entry_id': e.get('id'),
                'table': table,
                'entry_type': entry_type,
                'transaction_id': str(t.get('transaction_id')),
                'description': t.get('description') or '',
                'merchant_name': t.get('merchant_name') or '',
                'account_name': acc.get('alias') or acc.get('account_name') or '',
                'card_name': cards.get(card_id, '') if card_id else '',
                'credit_account_id': card_id,
                'date': when,
                'amount': float(t.get('amount') or 0) if split else float(e.get('amount') or 0),
                'category_id': cid,
                'category_name': names.get(cid, ''),
                'source': _source(t.get('custom_category_confidence')),
                'forecast': ({'amount': snap.get('amount'), 'date': snap.get('date')} if snap else None),
                'paybacks': _paybacks_for(user_id, table, snap),
                'back': _back_for(user_id, entry_type, e.get('id')),
                'choices': _choices(user_id, table, when, card_id),
            })
    items.sort(key=lambda i: (i['date'] or '', i['description']), reverse=True)
    return items


def _restore_forecast(user_id: int, table: str, entry_type: str, snap: Dict[str, Any],
                      txn_amount: float, this_entry_id: str) -> Optional[Dict[str, Any]]:
    """
    Put back the forecast a guess consumed, because the person said the
    transaction was something else.

    Still there (an allowance partly spent): the amount goes back into it.
    Gone (a bill settled in full, or the forecast that became this very
    entry): re-created where it was - on its own date when that is still
    ahead, or tomorrow when it had come due, as "No, ask me tomorrow" would
    have left it. A guess consumes a category's next forecast wherever it
    sits (next month's bill, next year's renewal), and putting that back
    on tomorrow made a bill due in October ask for money next week. Its
    record gets the amount back either way. Returns the row as the page
    needs to draw it, 'added' saying whether it is new.
    """
    import redis_manager
    from redis_crud import add_entry
    from bucket_utils import restore_bucket_for_category_change
    from recurring_bucket_manager import get_bucket_table_for_entry_table
    cid = snap.get('category_id')
    if cid is None:
        return None
    bucket_table = get_bucket_table_for_entry_table(table)
    forecast_amount = float(snap.get('amount') or 0)
    origin = snap.get('original_date') or snap.get('date')

    entries = redis_manager.get_table_cache(table, user_id) or []
    live = None
    if snap.get('entry_id') is not None and str(snap['entry_id']) != str(this_entry_id):
        live = next((e for e in entries if str(e.get('id')) == str(snap['entry_id']) and _flag(e.get('is_bucket'))), None)
    if live is not None:
        back = float(live.get('amount') or 0) + txn_amount
        if forecast_amount:
            back = min(back, forecast_amount)
        live['amount'] = back
        redis_manager.set_table_cache(table, user_id, entries, mark_dirty=True)
        try:
            restore_bucket_for_category_change(bucket_table, cid, origin, txn_amount, user_id, entry_type)
        except Exception as e:
            log_warning(logger, TAG, f'user {user_id}: could not restore the record for {table}/{cid}: {e}')
        return {'table': table, 'entry_id': live.get('id'), 'category_id': int(cid), 'date': _iso(live.get('date')),
                'amount': back, 'is_bucket': 1, 'processed': 0, 'removed': False,
                'original_date': _iso(live.get('original_date')), 'added': False}

    # An allowance whose period the bank has already reported in full was
    # released by the pull; putting money back into it would re-create a
    # plan for a week that is over.
    synced = last_sync_date(user_id)
    if (snap.get('recurring_id') is not None and origin and synced and _iso(origin) <= synced
            and _is_allowance(user_id, table, snap)):
        # No plan comes back, but the week's record still had the guess taken
        # off it, and the record is that week's account of what it cost - the
        # Summary page reads its "last" side from it. Returning before this
        # left a $290 charge moved to Car Expenses still counted against a
        # $55 week of Gas (2026-11-07), and Summary showed $343 spent.
        try:
            restore_bucket_for_category_change(bucket_table, cid, origin, txn_amount, user_id, entry_type)
        except Exception as e:
            log_warning(logger, TAG, f'user {user_id}: could not restore the record for {table}/{cid}: {e}')
        return None
    # Its own date when still ahead; otherwise the first day the bank has
    # not reported, where a deferred forecast would sit.
    first_open = _defer_day(user_id)
    back_on = max(first_open, _iso(snap.get('date')) or first_open)
    data = {'category_id': int(cid), 'date': back_on, 'original_date': origin, 'amount': forecast_amount,
            'recurring_id': snap.get('recurring_id'), 'is_bucket': 1,
            'original_amount': snap.get('original_amount') or forecast_amount,
            'processed': 0, 'auto_confirmed': 0, 'is_auto_adjustment': 0, 'pending': 0}
    if table != 'income_entries':
        data['bundle_item_id'] = None
    elif payback.is_payback(snap):
        # Money coming back for a shared bill (payback.py) comes back as that,
        # and has no record of the category's to restore.
        data['payback_of'], data['payback_entry'] = snap.get('payback_of'), snap.get('payback_entry')
    eid = add_entry(table, data, user_id)
    if not eid:
        return None
    try:
        if not payback.is_payback(snap):
            restore_bucket_for_category_change(bucket_table, cid, origin, forecast_amount, user_id, entry_type)
    except Exception as e:
        log_warning(logger, TAG, f'user {user_id}: could not restore the record for {table}/{cid}: {e}')
    return {'table': table, 'entry_id': int(eid), 'category_id': int(cid), 'date': back_on,
            'amount': forecast_amount, 'is_bucket': 1, 'processed': 0, 'removed': False,
            'original_date': origin, 'original_amount': data['original_amount'], 'added': True}


def confirm(user_id: int, transaction_id: str, entry_id: int, entry_type: str,
            category_id: int, paybacks: Optional[Dict[Any, Any]] = None) -> Tuple[bool, str, Optional[Dict[str, Any]]]:
    """
    The person's answer for one bank row: the guessed category kept, or the
    entry moved to another.

    Moving it undoes the guess first - the forecast it consumed comes back
    (see _restore_forecast) - then the entry goes into the new category and
    consumes that one's forecast, exactly as the guess did. Either way the
    choice is remembered for the merchant. Returns (ok, message, change);
    change carries 'restored' when a forecast came back, so the page can
    draw it.

    paybacks: for a bill someone pays part of back, what the person says is
    really coming back for this charge, {income category id: amount}
    (payback.set_amounts).
    """
    import redis_manager
    from redis_crud import upsert_category_memory
    from bank_redis import get_linked_transactions, bulk_upsert_linked_transactions
    from bucket_utils import find_next_bucket_for_category, process_manual_entry_with_bucket

    table = ENTRY_TABLES.get(entry_type)
    if table not in PENDING_TABLES:
        return False, 'Unknown entry type.', None
    entries = redis_manager.get_table_cache(table, user_id)
    if entries is None:
        # Not loaded is not a refusal. The prompt can arrive here straight
        # after a request that dropped the cache - adding a recurring entry
        # forces a flush and leaves the tables to be read back - so they are
        # read back now, as a page load would.
        _ensure_hydrated(user_id)
        entries = redis_manager.get_table_cache(table, user_id)
    if entries is None:
        return False, 'Your data is not loaded yet. Try again in a moment.', None
    target = next((e for e in entries if str(e.get('id')) == str(entry_id)), None)
    if target is None:
        return False, 'That entry is no longer there.', None
    names = _category_names(user_id, table)
    new_cid = int(category_id)
    if new_cid not in names:
        return False, 'That category does not exist.', None
    row = next((t for t in (get_linked_transactions(user_id) or [])
                if str(t.get('transaction_id')) == str(transaction_id)), None)
    old_cid = int(target['category_id']) if target.get('category_id') is not None else None
    when = _iso(target.get('date'))
    amount = float(target.get('amount') or 0)
    moved = new_cid != old_cid

    import bank_split
    if row and bank_split.parts_of(row):
        if moved:
            return False, 'This charge is split. Change the split instead.', None
        return bank_split.confirm_parts(user_id, row, entry_type)

    target['pending'] = 0
    target['auto_confirmed'] = 0
    target['processed'] = 1
    if moved:
        target['category_id'] = new_cid
        # The statement an interest charge answers, or nothing - a bank row
        # is a record of money that moved, never a forecast carried forward.
        target['original_date'] = _interest_statement(user_id, table, new_cid, when)
    redis_manager.set_table_cache(table, user_id, entries, mark_dirty=True)

    restored = None
    together: List[Dict[str, Any]] = []
    together_changes: List[Dict[str, Any]] = []
    row_update: Dict[str, Any] = {}
    if moved:
        snap = (row or {}).get('depleted_bucket')
        if isinstance(snap, str):
            try:
                snap = json.loads(snap)
            except ValueError:
                snap = None
        if snap:
            restored = _restore_forecast(user_id, table, entry_type, snap, amount, str(entry_id))
            if table == 'expense_entries':
                # Not this bill's charge after all: what comes back for it is
                # what the plan says again.
                try:
                    payback.reset_occurrence(user_id, snap)
                except Exception as e:
                    log_warning(logger, TAG, f'user {user_id}: could not reset the money coming back: {e}')
        new_snap = None
        pays = payback.settles(user_id, new_cid, amount, when) if table == 'income_entries' else []
        if len(pays) > 1:
            # The month's $410 and the $75 for groceries, in one transfer.
            plan = {'entry_type': entry_type, 'table': table, 'credit_account_id': None}
            together, together_changes = bank_split.file_together(user_id, plan, new_cid, when, amount, pays, 0,
                                                                  entry_id=target.get('id'))
        try:
            if together:
                new_snap = together[0]['depleted_bucket']
                row_update['split_parts'] = together if len(together) > 1 else None
            bucket = None if together else \
                find_next_bucket_for_category(table, new_cid, user_id, as_of=_parse(when), amount=amount)
            if bucket:
                new_snap = _snapshot(table, bucket)
                owed = _owed_period(user_id, table, bucket, when)
                if owed and not target.get('original_date'):
                    target['original_date'] = owed
            if table == 'income_entries' and not together:
                # Money back for a shared bill or charge, or no longer (payback.py).
                for field in ('payback_of', 'payback_entry'):
                    target[field] = (new_snap or {}).get(field)
                # This entry only, in the list as it is now: `entries` was read
                # before the old category's forecast was put back, and saving
                # it took that forecast out of the budget again.
                bank_split._patch(user_id, table, target.get('id'), original_date=target.get('original_date'),
                                  payback_of=target['payback_of'], payback_entry=target['payback_entry'])
        except Exception as e:
            log_warning(logger, TAG, f'user {user_id}: could not look ahead at the forecast for {table}/{new_cid}: {e}')
        try:
            if not together:
                process_manual_entry_with_bucket(table, new_cid, when, Decimal(str(amount)), user_id,
                                                 as_of=_parse(when))
        except Exception as e:
            log_exception(logger, TAG, f'user {user_id}: depleting the forecast for {table}/{new_cid} failed: {e}')
        # Both cards' sides follow the budget: the one the entry left (its
        # restored forecast, or nothing) and the one it joined.
        if old_cid is not None:
            _sync_mirror_payment(user_id, entry_type, old_cid, when,
                                 (snap or {}).get('date') if isinstance(snap, dict) else None)
        _sync_mirror_payment(user_id, entry_type, new_cid, when, new_snap.get('date') if new_snap else None)
        row_update['depleted_bucket'] = new_snap

    direction = 'incoming' if entry_type == 'income' else 'outgoing'
    canonical = _canonical(user_id, entry_type, new_cid)
    # Uncategorized is the absence of an answer, not one to remember.
    if row and canonical and (names.get(new_cid) or '').lower() != 'uncategorized':
        for key in {row.get('description'), row.get('merchant_name')} - {None, ''}:
            try:
                upsert_category_memory(user_id, merchant_id=None, description=key,
                                       category_id=canonical, category_type=direction)
            except Exception as e:
                log_warning(logger, TAG, f'user {user_id}: could not remember the category for {key!r}: {e}')
    if row:
        row_update.update({'transaction_id': str(transaction_id), 'custom_category_suggestion': names.get(new_cid),
                           'custom_category_id': canonical, 'custom_category_type': direction})
        bulk_upsert_linked_transactions([row_update], user_id)

    if paybacks and table == 'expense_entries':
        bill = row_update.get('depleted_bucket') if moved else (row or {}).get('depleted_bucket')
        if isinstance(bill, str):
            try:
                bill = json.loads(bill)
            except ValueError:
                bill = None
        if bill:
            try:
                payback.set_amounts(user_id, bill, paybacks)
            except Exception as e:
                log_exception(logger, TAG, f'user {user_id}: saving what comes back failed: {e}')

    try:
        # From the statement an interest charge answers when it is earlier
        # than the day it posted - see _interest_statement.
        since = when
        statement = _iso(target.get('original_date')) if target.get('original_date') else None
        if statement and statement < since:
            since = statement
        recalc(user_id, since, cards=(table == 'c_expense_entries'))
    except Exception as e:
        log_exception(logger, TAG, f'user {user_id}: recalculation after confirming failed: {e}')

    change = {'table': table, 'entry_id': target.get('id'), 'category_id': new_cid, 'action': 'categorise',
              'removed': False, 'date': when, 'amount': amount, 'is_bucket': 0, 'processed': 1,
              'original_date': None, 'restored': restored}
    if together:
        change = dict(together_changes[0], parts=together_changes, restored=restored)
    return True, 'Recorded.', change


# ---------------------------------------------------------------- balances

def record_balances(user_id: int, balances: List[Dict[str, Any]]) -> int:
    """
    What the bank said each linked account holds at pull time, onto the
    linked_accounts rows - the bank page shows it, and the reconcile that
    runs when the modal is completed reuses it rather than asking again.
    """
    from bank_redis import update_linked_account_fields, _get_all_linked_accounts_raw
    active = {str(a.get('account_id')): a for a in (_get_all_linked_accounts_raw(user_id) or [])
              if _flag(a.get('is_active', 1))}
    written = 0
    for b in balances or []:
        aid = str(b.get('account_id') or '')
        if aid not in active or b.get('current_balance') is None:
            continue
        fields = {'current_balance': b['current_balance']}
        if b.get('available_balance') is not None:
            fields['available_balance'] = b['available_balance']
        try:
            if update_linked_account_fields(aid, fields, user_id):
                written += 1
        except Exception as e:
            log_warning(logger, TAG, f'user {user_id}: could not record the balance of {aid}: {e}')
    return written


def in_transit_payments(user_id: int, card_links: Dict[int, str], as_of: str) -> Dict[int, float]:
    """
    {credit_account_id: amount} of payments that have left checking for a
    card but that the card's own feed has not posted by as_of.

    A payment to a card reaches the app the day it leaves checking - an
    expense in the card's payment category, mirrored onto the card - while
    the card company posts it a day or three later. In between the bank
    still has the card owing what it owed, and measured against that the
    app looks wrong by exactly the payment: on BA-01 a 240.00 payment left
    on 10-14, the next morning wrote -240 onto the card as a correction and
    the morning after +240 back. The card's figure is fairer with the
    payment counted as on its way.

    A payment is the budget's real (not forecast) spending in a card's
    payment category on a day in the IN_TRANSIT_DAYS up to as_of. The card
    has posted it when a payment of the same amount (to the cent) has
    arrived on the card's linked account on or before as_of, no more than
    IN_TRANSIT_EARLY_DAYS before it left checking. Each posted payment
    answers for one sent one, earliest first.

    card_links: {credit_account_id: linked account_id}.
    """
    import redis_manager
    from bank_redis import get_linked_transactions
    if not card_links:
        return {}
    first = (_parse(as_of) - timedelta(days=IN_TRANSIT_DAYS - 1)).isoformat()
    mirror_of: Dict[int, int] = {}
    for c in redis_manager.get_table_cache('expense_categories', user_id) or []:
        if _flag(c.get('is_credit_account')) and c.get('credit_account_id') and c.get('id') is not None:
            card = int(c['credit_account_id'])
            if card in card_links:
                mirror_of[int(c['id'])] = card
    if not mirror_of:
        return {}

    # Sent: per card, each payment as its own entry - two sent on one day are
    # two postings on the card, not one.
    sent: Dict[int, List[Tuple[str, float]]] = {}
    for e in redis_manager.get_table_cache('expense_entries', user_id) or []:
        card = mirror_of.get(int(e.get('category_id') or 0))
        d = _iso(e.get('date'))
        if card is None or not d or not (first <= d <= as_of) or _flag(e.get('is_bucket')):
            continue
        sent.setdefault(card, []).append((d, round(float(e.get('amount') or 0), 2)))

    # Posted: money arriving on each card's account, by as_of.
    posted: Dict[str, List[Tuple[str, int]]] = {}
    for t in get_linked_transactions(user_id) or []:
        if _flag(t.get('pending')) or t.get('transaction_type') == 'expense':
            continue
        d = _iso(t.get('date'))
        if d and d <= as_of:
            posted.setdefault(str(t.get('account_id') or ''), []).append((d, _cents(t.get('amount')) or 0))

    out: Dict[int, float] = {}
    for card, payments in sent.items():
        arrived = sorted(posted.get(card_links[card], []))
        used = [False] * len(arrived)
        waiting = 0.0
        for d, amount in sorted(payments):
            if amount <= 0:
                continue
            earliest = (_parse(d) - timedelta(days=IN_TRANSIT_EARLY_DAYS)).isoformat()
            hit = next((i for i, (pd, cents) in enumerate(arrived)
                        if not used[i] and pd >= earliest and cents == _cents(amount)), None)
            if hit is None:
                waiting += amount
            else:
                used[hit] = True
        if waiting:
            out[card] = round(waiting, 2)
    return out


def _payment_categories(user_id: int) -> Dict[int, int]:
    """{credit_account_id: its payment ("mirror") expense category id}."""
    import redis_manager
    out: Dict[int, int] = {}
    for c in redis_manager.get_table_cache('expense_categories', user_id) or []:
        if _flag(c.get('is_credit_account')) and c.get('credit_account_id') and c.get('id') is not None:
            out.setdefault(int(c['credit_account_id']), int(c['id']))
    return out


def unsent_card_payments(user_id: int, card_links: Dict[int, str], sent_through: Optional[str],
                         today: str) -> Dict[int, List[Dict[str, Any]]]:
    """
    {credit_account_id: [linked row]} - payments that arrived on a card, not
    yet recorded, that the checking account has not sent.

    A card's own feed can post a payment before checking does: on BA-01 a
    350.00 autopay posted on Quicksilver on Saturday 2026-11-14 while checking
    had still not shown it on the Monday. The budget holds the payment as a
    forecast, the morning comparison leaves forecasts out, and so it wrote
    -350.00 onto the card as a correction while the forecast went on paying
    the card too - twice, and a payment plan on the card read it as overpaid.

    Sent is a real payment in the card's payment category (on or before
    sent_through, when given) of the same amount to the cent, dated from
    IN_TRANSIT_DAYS before the card posted it to CARD_FIRST_DAYS after. Each
    sent payment answers for one arrival, earliest first. Arrivals from
    CARD_FIRST_FROM and within CARD_FIRST_DAYS + OVERLAP_DAYS of today only:
    older ones were settled already, one way or the other.
    """
    import redis_manager
    from bank_redis import get_linked_transactions
    if not card_links:
        return {}
    floor = max(CARD_FIRST_FROM, (_parse(today) - timedelta(days=CARD_FIRST_DAYS + OVERLAP_DAYS)).isoformat())
    by_link = {aid: card for card, aid in card_links.items()}
    arrived: Dict[int, List[Dict[str, Any]]] = {}
    for t in get_linked_transactions(user_id) or []:
        if _flag(t.get('pending')) or t.get('transaction_type') == 'expense' or t.get('imported_to_entry_id'):
            continue
        card = by_link.get(str(t.get('account_id') or ''))
        d = _iso(t.get('date'))
        if card is None or not d or d < floor or d > today:
            continue
        arrived.setdefault(card, []).append(t)
    if not arrived:
        return {}

    pay_cat = _payment_categories(user_id)
    sent: Dict[int, List[Tuple[str, int]]] = {}
    cards_of = {cid: card for card, cid in pay_cat.items()}
    for e in redis_manager.get_table_cache('expense_entries', user_id) or []:
        card = cards_of.get(int(e.get('category_id') or 0))
        d = _iso(e.get('date'))
        if card is None or not d or _flag(e.get('is_bucket')) or (sent_through and d > sent_through):
            continue
        sent.setdefault(card, []).append((d, _cents(e.get('amount')) or 0))

    out: Dict[int, List[Dict[str, Any]]] = {}
    for card, rows in arrived.items():
        payments = sorted(sent.get(card, []))
        used = [False] * len(payments)
        for t in sorted(rows, key=lambda r: _iso(r.get('date')) or ''):
            d = _iso(t.get('date'))
            lo = (_parse(d) - timedelta(days=IN_TRANSIT_DAYS)).isoformat()
            hi = (_parse(d) + timedelta(days=CARD_FIRST_DAYS)).isoformat()
            cents = _cents(t.get('amount'))
            hit = next((i for i, (sd, c) in enumerate(payments)
                        if not used[i] and lo <= sd <= hi and c == cents), None)
            if hit is None:
                out.setdefault(card, []).append(t)
            else:
                used[hit] = True
    return out


def card_first_payments(user_id: int, card_links: Dict[int, str], as_of: str) -> Dict[int, float]:
    """
    {credit_account_id: amount} that has arrived on a card by as_of without
    checking having sent it by then (unsent_card_payments) - the card's
    figure is that much lower than the budget's real entries, and rightly:
    the budget is waiting for checking. The comparison adds it back, as
    in_transit_payments takes back a payment the card has not posted, until
    checking sends it or, CARD_FIRST_DAYS on, it is recorded on the card.
    """
    today = _user_today(user_id).isoformat()
    out: Dict[int, float] = {}
    for card, rows in unsent_card_payments(user_id, card_links, as_of, today).items():
        total = sum(float(t.get('amount') or 0) for t in rows if (_iso(t.get('date')) or '') <= as_of)
        if total:
            out[card] = round(total, 2)
    return out


def _card_links(user_id: int, accounts: Dict[str, Dict[str, Any]]) -> Dict[int, str]:
    """{credit_account_id: linked account_id} for the linked cards among accounts."""
    from bank_redis import linked_account_kind, get_credit_account_for_linked_account
    out: Dict[int, str] = {}
    for aid, acc in accounts.items():
        if linked_account_kind(acc) != 'credit':
            continue
        card = get_credit_account_for_linked_account(user_id, aid)
        if card and card.get('id') is not None:
            out[int(card['id'])] = aid
    return out


def _settle_card_first_forecast(user_id: int, card: int, row: Dict[str, Any]) -> None:
    """
    A payment that arrived on a card from somewhere other than checking
    answers for the card's open payment forecast nearest its day (within
    CARD_FIRST_DAYS of it, or of the day a late one was due), which checking
    is now not going to pay - so that one is taken off, as a skip would. Not
    for an amount less than half the forecast: that is more like a refund
    than this month's payment.
    """
    import redis_manager
    from bucket_confirmation import resolve
    cid = _payment_categories(user_id).get(int(card))
    if cid is None:
        return
    d = _parse(_iso(row.get('date')))
    amount = float(row.get('amount') or 0)
    best = None
    for e in redis_manager.get_table_cache('expense_entries', user_id) or []:
        if int(e.get('category_id') or 0) != cid or not _flag(e.get('is_bucket')):
            continue
        days = [abs((_parse(x) - d).days) for x in (_iso(e.get('date')), _iso(e.get('original_date'))) if x]
        if not days or min(days) > CARD_FIRST_DAYS or amount < float(e.get('amount') or 0) / 2:
            continue
        if best is None or min(days) < best[0]:
            best = (min(days), e)
    if best is None:
        return
    ok, msg, _ = resolve(user_id, 'expense_entries', best[1].get('id'), 'skip')
    log_info(logger, TAG, f"user {user_id}: card {card}'s payment of {amount:.2f} on {d} answered for the "
                          f"forecast of {best[1].get('date')}: {msg if ok else 'not taken - ' + str(msg)}")


def feed_as_of(user_id: int, balances: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    The bank's balances turned into what the app should show, grouped by the
    day each one actually speaks for.

    A balance is a moment, and the moment is the bank's: the Bridge stamps one
    just after midnight UTC, which for anyone west of it is the evening
    before. Read in the user's own zone that stamp says which of their days
    the figure is the end of, and that is the day the app is measured on -
    never later than yesterday, because today's forecasts are still open.
    Whatever posted after that day is taken back out of the figure, per
    account, because the bank's number is a moment and a day is not.

    Nothing is skipped for being old. A stamp from the day before yesterday
    is not a reason not to balance; it is a reason to balance against the day
    it belongs to.

    A card's figure has the payments still on their way to it taken off
    (in_transit_payments), since the app already holds them.

    Returns [{'as_of', 'checking', 'savings', 'cards': {credit_account_id:
    owed}, 'card_links', 'in_transit': {credit_account_id: amount},
    'card_first': {credit_account_id: amount}}], one per distinct day,
    earliest first.
    """
    from bank_redis import (_get_all_linked_accounts_raw, linked_account_kind,
                            get_credit_account_for_linked_account, get_linked_transactions)
    yesterday = (_user_today(user_id) - timedelta(days=1)).isoformat()
    active = {str(a.get('account_id')): a for a in (_get_all_linked_accounts_raw(user_id) or [])
              if _flag(a.get('is_active', 1))}

    # The day each account's figure is the end of.
    day_of: Dict[str, str] = {}
    for b in balances or []:
        aid = str(b.get('account_id') or '')
        if not aid or aid not in active or b.get('current_balance') is None:
            continue
        stamped = _iso(b.get('balance_date'))
        day_of[aid] = stamped if stamped and stamped < yesterday else yesterday

    # Signed movements posted after that day, per account.
    moved: Dict[str, float] = {}
    for t in get_linked_transactions(user_id) or []:
        if _flag(t.get('pending')):
            continue
        aid = str(t.get('account_id') or '')
        day = day_of.get(aid)
        d = _iso(t.get('date'))
        if not day or not d or d <= day:
            continue
        signed = float(t.get('amount') or 0) * (1 if t.get('transaction_type') == 'income' else -1)
        moved[aid] = moved.get(aid, 0.0) + signed

    groups: Dict[str, Dict[str, Any]] = {}
    for b in balances or []:
        aid = str(b.get('account_id') or '')
        day = day_of.get(aid)
        if not day:
            continue
        as_of = float(b['current_balance']) - moved.get(aid, 0.0)
        group = groups.setdefault(day, {'as_of': day, 'checking': None, 'savings': None, 'cards': {},
                                        'card_links': {}, 'in_transit': {}})
        kind = linked_account_kind(active[aid])
        if kind == 'checking':
            group['checking'] = as_of
        elif kind == 'savings':
            group['savings'] = as_of
        elif kind == 'credit':
            card = get_credit_account_for_linked_account(user_id, aid)
            if card and card.get('id') is not None:
                # A card's balance from the bank is what is owed, negative.
                group['cards'][int(card['id'])] = abs(as_of)
                group['card_links'][int(card['id'])] = aid

    # A payment on its way: the app has it already, the card's figure not yet.
    # And the other way round: the card has it, checking has not sent it yet.
    for day, group in groups.items():
        waiting = in_transit_payments(user_id, group['card_links'], day)
        for card, amount in waiting.items():
            group['cards'][card] = round(group['cards'][card] - amount, 2)
        group['in_transit'] = waiting
        if waiting:
            log_info(logger, TAG, f'user {user_id}: as of {day}, card payment(s) on their way: {waiting}')
        early = card_first_payments(user_id, group['card_links'], day)
        for card, amount in early.items():
            group['cards'][card] = round(group['cards'][card] + amount, 2)
        group['card_first'] = early
        if early:
            log_info(logger, TAG, f'user {user_id}: as of {day}, card payment(s) checking has not sent yet: {early}')
    return [groups[d] for d in sorted(groups)]


def reconcile(user_id: int, balances: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """
    Bring the app's balances to the bank's, each account measured on the day
    its figure speaks for (feed_as_of), with the corrections auto_balance
    writes for a typed figure.

    Forecasts are left out of the app's side: the bank's figure is money that
    moved, and a plan it has not seen is not a discrepancy to be corrected
    into a real entry. Nothing is confirmed on the way either - a forecast
    the feed answers for has been matched or moved on already, and one it
    does not answer for is the evening prompt's.

    None when there was nothing to compare.
    """
    import auto_balance
    from app import app
    groups = [g for g in feed_as_of(user_id, balances)
              if g['checking'] is not None or g['savings'] is not None or g['cards']]
    if not groups:
        return None
    if len(groups) > 1 or groups[0]['as_of'] < (_user_today(user_id) - timedelta(days=1)).isoformat():
        log_info(logger, TAG, f"user {user_id}: balancing against the bank as of "
                              f"{', '.join(g['as_of'] for g in groups)}")
    merged: Optional[Dict[str, Any]] = None
    with app.app_context():
        # The cards' stored balances, fresh, from the earliest day about to be
        # measured. The comparison reads a stored figure, and a pull that
        # imported and moved nothing left it exactly as it found it - which
        # was fine until the day the figure itself was wrong: after a release
        # that changed where a charge counts, a Sync now measured yesterday
        # against a balance nothing had recomputed and wrote the difference
        # off as a correction. One short walk per pull is cheaper than that.
        card_days = [g['as_of'] for g in groups if g['cards']]
        if card_days:
            try:
                from app import _recalc_ca_daily_balance
                _recalc_ca_daily_balance(user_id, _parse(min(card_days)))
            except Exception as e:
                log_exception(logger, TAG, f'user {user_id}: refreshing the card balances before comparing failed: {e}')
        for g in groups:
            result = auto_balance.reconcile_to_feed(user_id, checking=g['checking'], savings=g['savings'],
                                                   cards=g['cards'], on_date=_parse(g['as_of']),
                                                   confirm_buckets=False, ignore_forecasts=True)
            if merged is None:
                merged = result
            else:
                merged['checking'] = merged.get('checking') or result.get('checking')
                merged['savings'] = merged.get('savings') or result.get('savings')
                merged['cards'] = (merged.get('cards') or []) + (result.get('cards') or [])
    if merged is not None:
        merged['as_of'] = groups[0]['as_of']
    return merged


def reconcile_summary(result: Optional[Dict[str, Any]]) -> str:
    """One clause for a toast."""
    if not result:
        return ''
    parts = []
    chk = result.get('checking') or {}
    if chk.get('error'):
        return f"Balances not matched: {chk['error']}"
    for label, r in (('checking', chk), ('savings', result.get('savings') or {})):
        if r and r.get('entry_written'):
            parts.append(f"{label} corrected by {abs(float(r.get('difference') or 0)):.2f}")
    cards = [c for c in (result.get('cards') or []) if c.get('entry_written')]
    if cards:
        parts.append(f"{len(cards)} card{'s' if len(cards) != 1 else ''} corrected")
    if not parts:
        return 'Balances match the bank.'
    return 'Balances matched to the bank: ' + ', '.join(parts) + '.'


# ------------------------------------------------------------- notification

def _count_pending_db(user_id: int) -> int:
    queries = (
        ('income', "SELECT e.id FROM income_entries e JOIN income_categories c ON c.id = e.category_id "
                   " WHERE c.user_id = %s AND e.pending = 1"),
        ('expense', "SELECT e.id FROM expense_entries e JOIN expense_categories c ON c.id = e.category_id "
                    " WHERE c.user_id = %s AND e.pending = 1"),
        ('c_expense', "SELECT e.id FROM c_expense_entries e JOIN c_expense_categories c ON c.id = e.category_id "
                      "  JOIN credit_accounts a ON a.id = c.account_id WHERE a.user_id = %s AND e.pending = 1"),
    )
    import bank_split
    total = 0
    try:
        with get_db_pool().get_cursor(dictionary=True) as cursor:
            cursor.execute("SELECT imported_entry_type, split_parts FROM linked_transactions "
                           " WHERE user_id = %s AND split_parts IS NOT NULL", (user_id,))
            extra = bank_split.extra_entries(cursor.fetchall())
            for entry_type, sql in queries:
                cursor.execute(sql, (user_id,))
                total += sum(1 for r in cursor.fetchall() or [] if (entry_type, str(r['id'])) not in extra)
    except Exception as e:
        log_exception(logger, TAG, f'user {user_id}: could not count pending entries: {e}')
    return total


def count_pending(user_id: int) -> int:
    """How many imported entries still wait for the person - Redis when hydrated, MySQL otherwise."""
    import redis_manager
    if not redis_manager.is_user_hydrated(user_id):
        return _count_pending_db(user_id)
    import bank_split
    extra = bank_split.extra_entries(redis_manager.get_table_cache('linked_transactions', user_id))
    total = 0
    for entry_type, table in ENTRY_TABLES.items():
        if table not in PENDING_TABLES:
            continue
        rows = redis_manager.get_table_cache(table, user_id)
        if rows is None:
            return _count_pending_db(user_id)
        total += sum(1 for e in rows if _flag(e.get('pending')) and (entry_type, str(e.get('id'))) not in extra)
    return total


def _forget_notifications_cache(user_id: int) -> None:
    """Every notification writer must do this, or the badge counts one the page does not show."""
    import redis_manager
    try:
        if redis_manager._redis_client:
            redis_manager._redis_client.delete(f'notifications:v1:{user_id}')
    except Exception:
        pass


def _delete_notification(user_id: int) -> int:
    try:
        with get_db_pool().get_cursor(commit=True) as cursor:
            cursor.execute("DELETE FROM notifications WHERE user_id = %s AND type = %s", (user_id, NOTIFICATION_TYPE))
            n = cursor.rowcount
    except Exception as e:
        log_error(logger, TAG, f'user {user_id}: could not clear the pending notification: {e}')
        return 0
    if n:
        _forget_notifications_cache(user_id)
        try:
            from push_notifications import badge_changed
            badge_changed(user_id)
        except Exception:
            pass
    return n


def _notification_message(total: int) -> str:
    one = total == 1
    return (f'{total} bank transaction{"" if one else "s"} with a guessed category '
            f'{"is" if one else "are"} waiting to be checked. <a href="/dashboard">Check '
            f'{"it" if one else "them"}</a>.')


def notify(user_id: int, announce: bool = True) -> int:
    """
    The one notification saying how many imported entries wait, kept to the
    count (2026-10-18). Found by notifications.type, never by its wording.

    announce - a pull has just brought new ones: the notification there is
    restated, unread again and dated now, and emailed and pushed; with none
    there, one is made. It is never a second notification: the next day's
    transactions update yesterday's.

    Not announcing - the person has confirmed or removed some
    (refresh_notification): the count is rewritten quietly, and at zero the
    notification goes. With none there, nothing is made.

    The link is the dashboard: the modal opens there by itself, and the push
    deep-links wherever the message's href points. Returns the count.
    """
    total = count_pending(user_id)
    if total <= 0:
        _delete_notification(user_id)
        return 0
    message = _notification_message(total)
    try:
        with get_db_pool().get_cursor(commit=True) as cursor:
            cursor.execute("SELECT id, message FROM notifications WHERE user_id = %s AND type = %s ORDER BY id",
                           (user_id, NOTIFICATION_TYPE))
            rows = cursor.fetchall() or []
            ids = [r['id'] if isinstance(r, dict) else r[0] for r in rows]
            standing = ids[0] if ids else None
            if len(ids) > 1:
                cursor.execute(f"DELETE FROM notifications WHERE id IN ({','.join(['%s'] * (len(ids) - 1))})",
                               ids[1:])
            if standing is not None:
                if announce:
                    cursor.execute("UPDATE notifications SET message = %s, date = NOW(), is_read = 0 WHERE id = %s",
                                   (message, standing))
                else:
                    cursor.execute("UPDATE notifications SET message = %s WHERE id = %s", (message, standing))
    except Exception as e:
        log_error(logger, TAG, f'user {user_id}: could not update the pending notification: {e}')
        return total
    _forget_notifications_cache(user_id)
    if standing is None:
        if announce:
            from app import add_notification
            add_notification(user_id, message, kind=NOTIFICATION_TYPE, notification_type=NOTIFICATION_TYPE)
        return total
    if announce:
        # Restated rather than added, but still news: sent as add_notification sends.
        try:
            from app import _deliver_notification
            from datetime import datetime as _dt
            with get_db_pool().get_cursor(dictionary=True) as cursor:
                cursor.execute("SELECT email, email_notifications, first_name, email_notify_disabled "
                               "  FROM users WHERE id = %s", (user_id,))
                user = cursor.fetchone()
                cursor.execute("SELECT COUNT(*) AS total FROM notifications WHERE user_id = %s AND is_read = 0",
                               (user_id,))
                row = cursor.fetchone()
            unread = (row.get('total') if isinstance(row, dict) else (row[0] if row else 0)) or 0
            _deliver_notification(user_id, user, message, _dt.now(), standing, unread, kind=NOTIFICATION_TYPE)
        except Exception as e:
            log_warning(logger, TAG, f'user {user_id}: could not send the restated notification: {e}')
    return total


def refresh_notification(user_id: int) -> int:
    """The count rewritten after the person confirms or removes one; gone at zero."""
    return notify(user_id, announce=False)


def clear_notification_if_none(user_id: int) -> bool:
    """Drop the notification once nothing waits. True when one was dropped."""
    if count_pending(user_id) > 0:
        return False
    return _delete_notification(user_id) > 0


# -------------------------------------------------------------------- pull

def pull(user_id: int, source: str = 'manual') -> Dict[str, Any]:
    """
    _pull, with the user held hydrated from start to finish
    (redis_manager.held): the fetch alone can take a minute, and every step
    after it reads and writes the cache.
    """
    import redis_manager
    with redis_manager.held(user_id):
        return _pull(user_id, source)


def _pull(user_id: int, source: str = 'manual') -> Dict[str, Any]:
    """
    One pull for one user: fetch, normalize, reconcile with what is stored,
    store; then the posted rows into the budget, unmatched forecasts moved
    on, the totals recomputed, the notification refreshed. Returns what
    happened, for the button's toast and the daily pull's ledger:

        {'ok', 'error', 'message', 'fetched', 'new', 'updated', 'matched',
         'removed', 'pending', 'imported', 'skipped', 'deferred',
         'window_start', 'balances', 'errors'}

    'error' is a short stable code (the provider's, or 'no_accounts');
    'message' is for the person. A provider failure has already been
    recorded in the request ledger by the provider itself.
    """
    from providers import get_bank_provider
    from providers.simplefin import SimpleFINError

    result: Dict[str, Any] = {
        'ok': False, 'error': None, 'message': '', 'source': source,
        'fetched': 0, 'new': 0, 'updated': 0, 'matched': 0, 'removed': 0, 'pending': 0,
        'imported': 0, 'skipped': 0, 'deferred': 0, 'released': 0, 'reconciled': None,
        'window_start': None, 'balances': [], 'errors': [],
    }
    provider = get_bank_provider()
    if getattr(provider, 'name', 'null') != 'simplefin':
        result.update(error='no_provider', message='No bank provider is configured.')
        return result

    status = provider.status(user_id)
    if not status.get('connected'):
        result.update(error='no_credentials', message='No bank connection yet.')
        return result
    if status.get('needs_new_token'):
        result.update(error=status.get('last_error_code') or 'gen.auth',
                      message='SimpleFIN no longer accepts this connection. Paste a new Setup Token first.')
        return result

    accounts = importable_accounts(user_id)
    if not accounts:
        result.update(error='no_accounts', message='No checking or credit-card account is set to import.')
        return result

    try:
        _ensure_hydrated(user_id)
        from bank_redis import get_linked_transactions, update_last_linked_transaction_date
        import redis_manager

        stored = list(get_linked_transactions(user_id) or [])
        today = date.today()
        window_start, floors = plan_window(accounts, stored, link_moments(user_id), today)
        result['window_start'] = window_start

        try:
            fetched = provider.fetch_transactions_and_balances(user_id, start=window_start,
                                                               end=today.strftime('%Y-%m-%d'))
        except SimpleFINError as e:
            log_warning(logger, TAG, f'user {user_id}: pull refused: {e.code}')
            result.update(error=e.code, message=e.message)
            return result

        # The fetch is the slow part. Held, the user cannot have been
        # dehydrated during it - but a cache that went away anyway (another
        # process, a restart) is reloaded here rather than written into empty.
        _ensure_hydrated(user_id)

        result['balances'] = fetched.get('accounts') or []
        result['errors'] = fetched.get('errors') or []
        raw = fetched.get('transactions') or []
        result['fetched'] = len(raw)

        rows = normalize(raw, accounts, floors)
        upserts, deletes, counts = reconcile_pending(stored, rows, window_start, today)
        store(user_id, upserts, deletes)
        result.update(counts)
        result['pending'] = sum(1 for r in rows if r['pending'])
        update_last_linked_transaction_date(user_id)

        # Into the budget. The store is flushed first so an entry created
        # below can never outlive the transaction row it points at.
        redis_manager.flush_dirty_tables_for_user(user_id)
        made = create_entries(user_id)
        doubled = None
        try:
            doubled = payback.drop_doubled(user_id)
        except Exception as e:
            log_exception(logger, TAG, f'user {user_id}: looking for shares expected twice failed: {e}')
        moved, released, moved_from = defer_unmatched(user_id)
        result.update(imported=made['imported'], skipped=made['skipped'], deferred=moved, released=released)
        moved = moved + released
        if doubled:
            moved, moved_from = moved + 1, min(d for d in (doubled, moved_from) if d)
        if made['imported'] or moved:
            since = min(d for d in (made['earliest'], moved_from) if d) if (made['earliest'] or moved_from) else None
            try:
                # Cards too when a forecast moved: a card's bucket deferred
                # off yesterday changes yesterday's card balance, and the
                # reconcile below reads that balance. Left stale, it was
                # measured against a figure that still held the bucket, and
                # the difference was written as a correction.
                recalc(user_id, since, made['cards'] or bool(moved))
            except Exception as e:
                log_exception(logger, TAG, f'user {user_id}: recalculation after the pull failed: {e}')
            # The recalculation can put a forecast on a day the bank has
            # already spoken for - a card linked yesterday gets its first
            # projected interest charge on today's statement date - and the
            # pass above ran before it existed. Once more, so that charge
            # moves on today rather than sitting there until tomorrow's pull.
            # Idempotent: everything the first pass moved is past the cutoff.
            try:
                moved2, released2, moved_from2 = defer_unmatched(user_id)
                if moved2 or released2:
                    result['deferred'] = result.get('deferred', 0) + moved2
                    result['released'] = result.get('released', 0) + released2
                    moved += moved2 + released2
                    recalc(user_id, moved_from2, True)
            except Exception as e:
                log_exception(logger, TAG, f'user {user_id}: second deferral pass failed: {e}')
        if made['imported']:
            try:
                notify(user_id)
            except Exception as e:
                log_warning(logger, TAG, f'user {user_id}: notification after the pull: {e}')

        # The bank's balances: recorded, then matched. Every pull, so the
        # remainders are right the moment the bank speaks.
        record_balances(user_id, result['balances'])
        try:
            result['reconciled'] = reconcile(user_id, result['balances'])
        except Exception as e:
            log_exception(logger, TAG, f'user {user_id}: reconcile after the pull failed: {e}')
            result['reconciled'] = None

        try:
            redis_manager.flush_dirty_tables_for_user(user_id)
        except Exception as e:
            log_warning(logger, TAG, f'user {user_id}: post-pull flush: {e}')
        try:
            from app import _bump_data_version
            _bump_data_version(user_id)
        except Exception:
            pass

        result['ok'] = True
        result['message'] = _summary(result)
        log_info(logger, TAG, f'user {user_id} ({source}): window from {window_start}, '
                              f'{result["fetched"]} fetched, {counts["new"]} new, {counts["updated"]} updated, '
                              f'{counts["matched"]} matched, {counts["removed"]} removed, '
                              f'{result["pending"]} pending; {made["imported"]} into the budget, '
                              f'{made["skipped"]} waiting, {result["deferred"]} forecast(s) moved on, '
                              f'{result["released"]} allowance(s) released')
        return result
    except Exception as e:
        log_exception(logger, TAG, f'user {user_id}: pull failed: {e}')
        result.update(error='internal', message='The pull failed on this server. Try again later.')
        # Rows, deferrals and balances may already have been written before
        # it failed; open pages should still catch up with those.
        try:
            from app import _bump_data_version
            _bump_data_version(user_id)
        except Exception:
            pass
        return result


def _summary(result: Dict[str, Any]) -> str:
    """One line for a toast."""
    parts = []
    if result['new']:
        parts.append(f"{result['new']} new transaction{'s' if result['new'] != 1 else ''}")
    if result['imported']:
        parts.append(f"{result['imported']} added to the budget")
    if result['updated']:
        parts.append(f"{result['updated']} updated")
    if result['removed']:
        parts.append(f"{result['removed']} pending withdrawn")
    if not parts:
        return 'Nothing new from the bank.'
    return ', '.join(parts) + '.'
