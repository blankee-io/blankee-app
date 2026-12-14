"""
One bank transaction, several categories.

A landlord takes the rent and the utilities in one charge; an employer pays
two wages in one deposit. The bank reports one row, and until 1.73.0 one row
was one entry in one category: the other forecast found nothing to match it,
was moved on every morning, and kept asking for money already spent.

A split row has several entries, its PARTS, all on the bank's day, adding up
to the bank's figure to the cent. They are listed on the row itself:

    linked_transactions.split_parts = [
        {'entry_id', 'category_id', 'amount', 'depleted_bucket'}, ...]

The first part is also where imported_to_entry_id and depleted_bucket point,
which is what they mean on a row that is not split. A release that has never
heard of parts still sees the row as imported and leaves it alone.

Rules worth knowing before changing anything here:

  * The total never changes. Parts are validated against the bank's own
    figure, so neither the balance nor the comparison with the bank moves.

  * A bill's part settles the occurrence nearest the charge, whole, and one
    occurrence at most (NEAR_DAYS). An entry in a category normally consumes
    its next forecast wherever that sits; a split of something confirmed
    weeks ago must not reach for next month's rent.

  * An allowance's part draws on its period by the part's amount, as any
    purchase does.

  * Parts are written before anything is taken away, so a failure half way
    leaves the row as it was.

  * A merchant's split is remembered as CATEGORIES, never amounts: which
    lines there are, and which of them takes what is left. The amounts come
    from the forecasts each time, so a raised rent needs no telling. It sits
    beside the merchant's remembered category (category_memory.split_lines)
    and does not replace it.
"""

import json
from datetime import datetime, timedelta
from decimal import Decimal
from itertools import combinations
from typing import Any, Dict, List, Optional, Tuple

from log_config import get_logger, log_info, log_warning, log_exception

logger = get_logger(__name__)

TAG = 'BANK_SPLIT'

# How far from the charge a bill's occurrence may be and still be what a part
# of it settles. Half a month: nearer to this occurrence than to the next.
NEAR_DAYS = 15
# More parts than this is not one charge for several things.
MAX_PARTS = 10
# How many nearby bills are tried against a charge's total, and in how many
# at once, before a split is suggested from their amounts alone.
SUGGEST_FROM = 14
SUGGEST_UP_TO = 4


# ------------------------------------------------------------------ reading

def _json(value: Any) -> Any:
    """A JSON column's value: parsed when it came back from MySQL as text."""
    if isinstance(value, str):
        try:
            return json.loads(value)
        except ValueError:
            return None
    return value


def parts_of(row: Optional[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """The parts a row is split into, or [] for a row that is not split."""
    parts = _json((row or {}).get('split_parts'))
    if not isinstance(parts, list) or len(parts) < 2:
        return []
    return [p for p in parts if isinstance(p, dict) and p.get('entry_id') is not None]


def entry_ids(row: Dict[str, Any]) -> List[int]:
    """Every entry a row stands for: its parts, or the one entry it became."""
    parts = parts_of(row)
    if parts:
        return [int(p['entry_id']) for p in parts]
    return [int(row['imported_to_entry_id'])] if row.get('imported_to_entry_id') else []


def extra_entries(rows: Optional[List[Dict[str, Any]]]) -> set:
    """
    {(entry_type, entry_id)} of every part but the first - what a count of
    waiting transactions must leave out, since the row is asked about once.
    """
    out = set()
    for r in rows or []:
        for p in parts_of(r)[1:]:
            out.add((str(r.get('imported_entry_type')), str(p['entry_id'])))
    return out


def _find_row(user_id: int, transaction_id: str) -> Optional[Dict[str, Any]]:
    from bank_redis import get_linked_transactions
    return next((t for t in (get_linked_transactions(user_id) or [])
                 if str(t.get('transaction_id')) == str(transaction_id)), None)


def _entries(table: str, user_id: int) -> List[Dict[str, Any]]:
    import redis_manager
    return redis_manager.get_table_cache(table, user_id) or []


def _plan(user_id: int, row: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Where an imported row lives: {'entry_type', 'table', 'credit_account_id'}."""
    from bank_import import ENTRY_TABLES, PENDING_TABLES
    entry_type = str(row.get('imported_entry_type') or '')
    table = ENTRY_TABLES.get(entry_type)
    if table not in PENDING_TABLES:
        return None
    card = None
    if entry_type == 'c_expense':
        import redis_manager
        entry = next((e for e in _entries(table, user_id)
                      if str(e.get('id')) == str(row.get('imported_to_entry_id'))), None)
        cat = next((c for c in (redis_manager.get_table_cache('c_expense_categories', user_id) or [])
                    if entry and str(c.get('id')) == str(entry.get('category_id'))), None)
        card = int(cat['account_id']) if cat and cat.get('account_id') is not None else None
        if card is None:
            return None
    return {'entry_type': entry_type, 'table': table, 'credit_account_id': card}


def _current(user_id: int, row: Dict[str, Any], table: str) -> Optional[List[Dict[str, Any]]]:
    """
    The row's parts as the budget holds them now: category and amount from
    the entries themselves, the consumed forecast from the row. None when an
    entry is missing - deleted by hand, so there is no row to split.
    """
    from bank_import import _flag
    by_id = {str(e.get('id')): e for e in _entries(table, user_id)}
    stored = parts_of(row) or [{'entry_id': row.get('imported_to_entry_id'),
                                'depleted_bucket': row.get('depleted_bucket')}]
    out = []
    for p in stored:
        e = by_id.get(str(p.get('entry_id')))
        if e is None or e.get('category_id') is None:
            return None
        snap = _json(p.get('depleted_bucket'))
        out.append({'entry_id': e['id'], 'category_id': int(e['category_id']),
                    'amount': round(float(e.get('amount') or 0), 2),
                    'pending': _flag(e.get('pending')),
                    'depleted_bucket': snap if isinstance(snap, dict) else None})
    return out


def _is_bill(table: str, category_id: int, user_id: int) -> bool:
    from bucket_utils import _get_wage_bill_for_category
    return bool(_get_wage_bill_for_category(table, category_id, user_id))


def _gap(entry: Dict[str, Any], when: str) -> Optional[int]:
    """
    Days between a forecast and a day: the nearer of where it sits and where
    it started, since one nobody matched has been moved on since.
    """
    from bank_import import _iso, _parse
    gaps = []
    for field in ('date', 'original_date'):
        d = _iso(entry.get(field))
        if d:
            gaps.append(abs((_parse(d) - _parse(when)).days))
    return min(gaps) if gaps else None


def _near_bills(user_id: int, table: str, when: str) -> Dict[int, Dict[str, Any]]:
    """{category_id: its open forecast nearest `when`}, within NEAR_DAYS."""
    from bank_import import _flag
    best: Dict[int, Tuple[int, Dict[str, Any]]] = {}
    for e in _entries(table, user_id):
        if _flag(e.get('is_bucket')) != 1 or e.get('category_id') is None:
            continue
        if e.get('payback_of') or e.get('payback_entry'):
            continue    # money back for something else, told by its amount (payback.py)
        try:
            if float(e.get('amount') or 0) <= 0:
                continue
            cid = int(e['category_id'])
        except (TypeError, ValueError):
            continue
        gap = _gap(e, when)
        if gap is None or gap > NEAR_DAYS:
            continue
        if cid not in best or gap < best[cid][0]:
            best[cid] = (gap, e)
    return {cid: e for cid, (_, e) in best.items()}


def _recorded(user_id: int, table: str, category_id: int, amount: float, when: str,
              taken: set) -> Optional[Dict[str, Any]]:
    """
    An entry the person typed that a part is: same category, same amount,
    within bank_import.RECORD_DAYS. The rule _record_pick applies to a whole
    row, applied to one part of it.
    """
    from bank_import import RECORD_DAYS, _flag, _iso, _parse
    best = None
    for e in _entries(table, user_id):
        if e.get('id') is None or str(e['id']) in taken:
            continue
        if _flag(e.get('is_bucket')) or _flag(e.get('pending')) or _flag(e.get('is_auto_adjustment')):
            continue
        try:
            if int(e.get('category_id') or 0) != int(category_id):
                continue
            if abs(round(float(e.get('amount') or 0), 2) - amount) > 0.005:
                continue
        except (TypeError, ValueError):
            continue
        d = _iso(e.get('date'))
        if not d:
            continue
        gap = abs((_parse(d) - _parse(when)).days)
        if gap <= RECORD_DAYS and (best is None or gap < best[0]):
            best = (gap, e)
    return best[1] if best else None


def _taken(user_id: int) -> set:
    """The ids of entries that belong to a bank row already."""
    from bank_redis import get_linked_transactions
    return {str(i) for r in (get_linked_transactions(user_id) or []) for i in entry_ids(r)}


# ------------------------------------------------------------------ writing

def _patch(user_id: int, table: str, entry_id: Any, **fields) -> Optional[Dict[str, Any]]:
    """Change one entry in the cache, where the flush will find it."""
    import redis_manager
    entries = _entries(table, user_id)
    target = next((e for e in entries if str(e.get('id')) == str(entry_id)), None)
    if target is None:
        return None
    target.update(fields)
    redis_manager.set_table_cache(table, user_id, entries, mark_dirty=True)
    return target


def _forget(user_id: int, table: str, entry_id: Any) -> None:
    """Take one entry out: from the cache now, from MySQL at the next flush."""
    import redis_manager
    from bucket_confirmation import _forget_entry
    entries = _entries(table, user_id)
    kept = [e for e in entries if str(e.get('id')) != str(entry_id)]
    if len(kept) != len(entries):
        _forget_entry(table, user_id, entry_id)
        redis_manager.set_table_cache(table, user_id, kept, mark_dirty=True)


def _change(table: str, entry: Dict[str, Any], added: bool = False) -> Dict[str, Any]:
    """What the page should do to its copy of an entry (applyBucketChanges)."""
    from bank_import import _flag, _iso
    return {'table': table, 'entry_id': entry.get('id'), 'category_id': int(entry['category_id']),
            'action': 'split', 'removed': False, 'added': added, 'date': _iso(entry.get('date')),
            'amount': float(entry.get('amount') or 0), 'is_bucket': _flag(entry.get('is_bucket')),
            'processed': _flag(entry.get('processed')), 'original_date': None, 'original_amount': None}


def _gone(table: str, entry_id: Any, category_id: int) -> Dict[str, Any]:
    return {'table': table, 'entry_id': entry_id, 'category_id': int(category_id),
            'action': 'split', 'removed': True}


def _settle_bill(user_id: int, table: str, forecast: Dict[str, Any]) -> None:
    """
    This occurrence has been paid: its forecast goes and its record is
    settled, as process_manual_entry_with_bucket does for a typed payment -
    but for THIS occurrence, not whichever that function would pick.
    """
    from bank_import import _iso
    from bucket_utils import subtract_from_bucket
    from recurring_bucket_manager import (get_bucket_record_by_category_date, get_bucket_table_for_entry_table,
                                          subtract_from_bucket_record_by_category_date)
    cid = int(forecast['category_id'])
    period = _iso(forecast.get('original_date') or forecast.get('date'))
    subtract_from_bucket(table, forecast['id'], Decimal(str(forecast.get('amount') or 0)), user_id)
    bucket_table = get_bucket_table_for_entry_table(table)
    if not bucket_table or not period:
        return
    record = get_bucket_record_by_category_date(bucket_table, cid, period, user_id)
    if record is not None and float(record.get('amount') or 0) > 0:
        subtract_from_bucket_record_by_category_date(bucket_table, cid, period,
                                                     Decimal(str(record['amount'])), user_id)


def _draw_allowance(user_id: int, table: str, category_id: int, when: str,
                    amount: float) -> Optional[Dict[str, Any]]:
    """Spend `amount` of an allowance's period; the forecast it came out of."""
    from bank_import import _parse, _snapshot
    from bucket_utils import find_next_bucket_for_category, process_manual_entry_with_bucket
    snapshot = None
    bucket = find_next_bucket_for_category(table, category_id, user_id, as_of=_parse(when))
    if bucket:
        snapshot = _snapshot(table, bucket)
    process_manual_entry_with_bucket(table, category_id, when, Decimal(str(amount)), user_id,
                                     as_of=_parse(when))
    return snapshot


def _give_back(user_id: int, plan: Dict[str, Any], category_id: int, when: str, amount: float) -> None:
    """
    Put money back into an allowance whose consumed forecast was not noted -
    one already spent, or an entry the person had typed.
    """
    from bank_import import _iso, _parse
    from bucket_utils import add_to_bucket, find_next_bucket_for_category, restore_bucket_for_category_change
    from recurring_bucket_manager import get_bucket_table_for_entry_table
    table = plan['table']
    bucket = find_next_bucket_for_category(table, category_id, user_id, as_of=_parse(when))
    if bucket:
        add_to_bucket(table, bucket['id'], Decimal(str(amount)), user_id)
    period = _iso((bucket or {}).get('original_date') or (bucket or {}).get('date')) or when
    restore_bucket_for_category_change(get_bucket_table_for_entry_table(table), category_id, period, amount,
                                       user_id, plan['entry_type'])


def _hand_back(user_id: int, plan: Dict[str, Any], part: Dict[str, Any], when: str,
               changes: List[Dict[str, Any]], dates: Dict[int, set]) -> None:
    """Undo what a part consumed."""
    from bank_import import _iso, _restore_forecast
    cid, amount, snap = part['category_id'], part['amount'], part.get('depleted_bucket')
    if snap:
        back = _restore_forecast(user_id, plan['table'], plan['entry_type'], snap, amount, str(part['entry_id']))
        if back:
            changes.append(back)
            dates.setdefault(cid, set()).add(_iso(back.get('date')))
        dates.setdefault(cid, set()).add(_iso(snap.get('date')))
    elif not _is_bill(plan['table'], cid, user_id):
        _give_back(user_id, plan, cid, when, amount)


def _write_part(user_id: int, plan: Dict[str, Any], when: str, category_id: int, amount: float, pending: int,
                taken: set, changes: List[Dict[str, Any]], dates: Dict[int, set]) -> Optional[Dict[str, Any]]:
    """
    One part that is not in the budget yet. An entry the person already typed
    is taken over; otherwise a new one is written and consumes its forecast.
    None when nothing could be written.
    """
    from bank_import import _interest_statement, _iso, _snapshot
    from redis_crud import add_entry
    table = plan['table']
    dates.setdefault(category_id, set()).add(when)

    record = _recorded(user_id, table, category_id, amount, when, taken)
    if record is not None:
        dates[category_id].add(_iso(record.get('date')))
        entry = _patch(user_id, table, record['id'], date=when, pending=pending, auto_confirmed=0)
        if entry is None:
            return None
        taken.add(str(record['id']))
        changes.append(_change(table, entry))
        return {'entry_id': record['id'], 'category_id': category_id, 'amount': amount, 'depleted_bucket': None}

    if table == 'income_entries':
        import payback
        pays = payback.settles(user_id, category_id, amount, when)
        if len(pays) == 1:
            made, done = file_together(user_id, plan, category_id, when, amount, pays, pending)
            if made:
                taken.add(str(made[0]['entry_id']))
                changes.extend(done)
                dates[category_id].add(_iso(pays[0].get('date')))
                return made[0]
    bill = _is_bill(table, category_id, user_id)
    forecast = _near_bills(user_id, table, when).get(category_id) if bill else None
    data = {'category_id': category_id, 'date': when,
            'original_date': _interest_statement(user_id, table, category_id, when),
            'amount': amount, 'recurring_id': None, 'is_bucket': 0, 'original_amount': None, 'processed': 1,
            'auto_confirmed': 0, 'is_auto_adjustment': 0, 'pending': pending}
    if table != 'income_entries':
        data['bundle_item_id'] = None
    eid = add_entry(table, data, user_id)
    if not eid:
        return None
    taken.add(str(eid))
    snapshot = None
    try:
        if forecast is not None:
            snapshot = _snapshot(table, forecast)
            _settle_bill(user_id, table, forecast)
            changes.append(_gone(table, forecast['id'], category_id))
        elif not bill:
            snapshot = _draw_allowance(user_id, table, category_id, when, amount)
    except Exception as e:
        log_exception(logger, TAG, f'user {user_id}: depleting the forecast for {table}/{category_id} failed: {e}')
    if snapshot:
        dates[category_id].add(_iso(snapshot.get('date')))
    changes.append(_change(table, dict(data, id=eid), added=True))
    return {'entry_id': eid, 'category_id': category_id, 'amount': amount, 'depleted_bucket': snapshot}


def file_together(user_id: int, plan: Dict[str, Any], category_id: int, when: str, amount: float,
                  forecasts: List[Dict[str, Any]], pending: int,
                  entry_id: Any = None) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    One payment that is several things in one category: the month's money and
    what is coming back for a charge (payback.settles). An entry for each, so
    each is settled, dated and labelled as itself; a transfer fee is shared
    between them by size. entry_id: the payment's entry when there is one
    already, which becomes the first. Returns (parts, changes for the page).
    """
    import payback
    from bank_import import _owed_period, _snapshot
    from redis_crud import add_entry
    table = plan['table']
    forecasts = sorted(forecasts, key=payback.is_payback)    # the category's own first
    planned = [round(float(f.get('amount') or 0), 2) for f in forecasts]
    shares = [round(amount * p / sum(planned), 2) for p in planned]
    most = planned.index(max(planned))
    shares[most] = round(shares[most] + amount - sum(shares), 2)
    parts: List[Dict[str, Any]] = []
    changes: List[Dict[str, Any]] = []
    for i, (f, share) in enumerate(zip(forecasts, shares)):
        snap, back = _snapshot(table, f), payback.is_payback(f)
        data = {'category_id': int(category_id), 'date': when, 'original_date': _owed_period(user_id, table, f, when),
                'amount': share, 'recurring_id': None, 'is_bucket': 0, 'original_amount': None, 'processed': 1,
                'auto_confirmed': 0, 'is_auto_adjustment': 0, 'pending': pending,
                'payback_of': f.get('payback_of') if back else None,
                'payback_entry': f.get('payback_entry') if back else None}
        if i == 0 and entry_id is not None:
            eid, fresh = (entry_id if _patch(user_id, table, entry_id, **data) is not None else None), False
        else:
            eid, fresh = add_entry(table, data, user_id), True
        if not eid:
            if not parts:
                return [], []
            # What could not be written of its own stays in the first, and
            # what it would have settled stays expected.
            first = parts[0]
            first['amount'] = round(first['amount'] + sum(shares[i:]), 2)
            _patch(user_id, table, first['entry_id'], amount=first['amount'])
            changes[0]['amount'] = first['amount']
            log_warning(logger, TAG, f'user {user_id}: a payment for {len(forecasts)} things filed as {len(parts)}')
            break
        if back:
            payback._drop(user_id, [f.get('id')])
        elif _is_bill(table, int(category_id), user_id):
            _settle_bill(user_id, table, f)
        else:
            snap = _draw_allowance(user_id, table, int(category_id), when, share)
        changes.append(_change(table, dict(data, id=eid), added=fresh))
        parts.append({'entry_id': eid, 'category_id': int(category_id), 'amount': share, 'depleted_bucket': snap})
    changes += [_gone(table, f.get('id'), category_id) for f in forecasts[:len(parts)]]
    return parts, changes


def _resize(user_id: int, plan: Dict[str, Any], part: Dict[str, Any], amount: float, when: str, pending: int,
            changes: List[Dict[str, Any]], dates: Dict[int, set]) -> Dict[str, Any]:
    """
    A part that keeps its category, at a new amount. A bill it settled stays
    settled - whatever was paid, that occurrence is done. An allowance gets
    the old amount back and has the new one drawn.
    """
    table, cid = plan['table'], part['category_id']
    snapshot = part.get('depleted_bucket')
    dates.setdefault(cid, set()).add(when)
    if abs(part['amount'] - amount) >= 0.005 and not _is_bill(table, cid, user_id):
        _hand_back(user_id, plan, part, when, changes, dates)
        snapshot = _draw_allowance(user_id, table, cid, when, amount)
    entry = _patch(user_id, table, part['entry_id'], amount=amount, pending=pending, auto_confirmed=0, processed=1)
    if entry is not None:
        changes.append(_change(table, entry))
    return {'entry_id': part['entry_id'], 'category_id': cid, 'amount': amount, 'depleted_bucket': snapshot}


def _drop(user_id: int, plan: Dict[str, Any], part: Dict[str, Any], when: str,
          changes: List[Dict[str, Any]], dates: Dict[int, set]) -> None:
    """A part that is no longer one: what it consumed comes back, and it goes."""
    dates.setdefault(part['category_id'], set()).add(when)
    _hand_back(user_id, plan, part, when, changes, dates)
    _forget(user_id, plan['table'], part['entry_id'])
    changes.append(_gone(plan['table'], part['entry_id'], part['category_id']))


def _row_fields(user_id: int, plan: Dict[str, Any], parts: List[Dict[str, Any]]) -> Dict[str, Any]:
    """What the linked row says about its parts."""
    from bank_import import _canonical, _category_names
    first = parts[0]
    return {'imported_to_entry_id': int(first['entry_id']), 'depleted_bucket': first.get('depleted_bucket'),
            'split_parts': parts if len(parts) > 1 else None,
            'custom_category_suggestion': _category_names(user_id, plan['table']).get(first['category_id']),
            'custom_category_id': _canonical(user_id, plan['entry_type'], first['category_id']),
            'custom_category_type': 'incoming' if plan['entry_type'] == 'income' else 'outgoing'}


def _touches_card(user_id: int, plan: Dict[str, Any], category_ids) -> bool:
    """Whether a card's own figures move: its expenses, or a payment towards it."""
    if plan['table'] == 'c_expense_entries':
        return True
    if plan['entry_type'] != 'expense':
        return False
    import redis_manager
    from bank_import import _flag
    wanted = {int(c) for c in category_ids}
    return any(int(c.get('id') or 0) in wanted and _flag(c.get('is_credit_account'))
               for c in redis_manager.get_table_cache('expense_categories', user_id) or [])


def _sync_mirrors(user_id: int, plan: Dict[str, Any], dates: Dict[int, set]) -> None:
    """Payments towards a card follow the budget, on every day one was touched."""
    from bank_import import _sync_mirror_payment
    for cid, days in dates.items():
        _sync_mirror_payment(user_id, plan['entry_type'], cid, *sorted(d for d in days if d))


def _since(user_id: int, table: str, when: str, category_ids) -> str:
    """The first day that changed: an interest charge answers its own statement."""
    from bank_import import _interest_statement
    first = when
    for cid in category_ids:
        statement = _interest_statement(user_id, table, cid, when)
        if statement and statement < first:
            first = statement
    return first


def _clean(user_id: int, plan: Dict[str, Any], total: float,
           lines: Any) -> Tuple[Optional[List[Tuple[int, float]]], str]:
    """The lines as [(category_id, amount)], or why they will not do."""
    from bank_import import _category_options
    if not isinstance(lines, list) or not lines:
        return None, 'Add at least one line.'
    if len(lines) > MAX_PARTS:
        return None, f'A charge can be split into {MAX_PARTS} lines at most.'
    allowed = {int(o['id']) for o in _category_options(user_id, plan['table'], plan['credit_account_id'])}
    out: List[Tuple[int, float]] = []
    seen = set()
    cents = 0
    for line in lines:
        try:
            cid = int(line.get('category_id'))
            amount = Decimal(str(line.get('amount')))
            if not amount.is_finite():
                raise ValueError
            amount = amount.quantize(Decimal('0.01'))
        except Exception:
            return None, 'Give every line a category and an amount.'
        if cid not in allowed:
            return None, 'That category cannot be used here.'
        if cid in seen:
            return None, 'Use each category once.'
        if amount <= 0:
            return None, 'Every line needs an amount above zero.'
        seen.add(cid)
        cents += int(amount * 100)
        out.append((cid, float(amount)))
    if cents != int(round(total * 100)):
        return None, 'The lines have to add up to what the bank charged.'
    return out, ''


class _Busy(Exception):
    pass


def _lock(user_id: int, transaction_id: str):
    """One split of a row at a time; two would each write the other's parts."""
    import redis_manager
    client = redis_manager._redis_client
    key = f'bank_split:{user_id}:{transaction_id}'
    if client is not None and not client.set(key, '1', nx=True, ex=60):
        raise _Busy()

    def release():
        try:
            if client is not None:
                client.delete(key)
        except Exception:
            pass
    return release


def split(user_id: int, transaction_id: str, lines: Any, rest: Any = None,
          remember: Optional[bool] = None) -> Tuple[bool, str, Dict[str, Any]]:
    """
    File a bank row under these lines, whatever it was filed under before:
    split it, change a split, or - with a single line - put it back as one
    entry. The row is confirmed by it.

    remember: True saves the lines as this merchant's split, False forgets
    the one saved, None leaves the memory alone.

    Returns (ok, message, result): result carries 'changes' for the page and,
    for a row that was waiting, 'confirmed' - the bills and wages just
    answered, for the caller to check for a changed habit.
    """
    from bank_import import _ensure_hydrated
    _ensure_hydrated(user_id)
    try:
        release = _lock(user_id, transaction_id)
    except _Busy:
        return False, 'This charge is already being saved.', {}
    try:
        return _split(user_id, transaction_id, lines, rest, remember)
    finally:
        release()


def _split(user_id, transaction_id, lines, rest, remember):
    from bank_import import _flag, _iso, recalc
    from bank_redis import bulk_upsert_linked_transactions
    row = _find_row(user_id, transaction_id)
    if row is None or not row.get('imported_to_entry_id'):
        return False, 'That bank transaction is not in your budget.', {}
    if _flag(row.get('pending')):
        return False, 'The bank has not posted this one yet.', {}
    plan = _plan(user_id, row)
    if plan is None:
        return False, 'This kind of transaction cannot be split.', {}
    current = _current(user_id, row, plan['table'])
    if not current:
        return False, 'That entry is no longer there.', {}
    total = round(float(row.get('amount') or 0), 2)
    if abs(sum(p['amount'] for p in current) - total) >= 0.005:
        # An entry here is the bank's figure or the row is not what it says.
        return False, "The entry no longer matches the bank's amount, so it cannot be split.", {}
    clean, why = _clean(user_id, plan, total, lines)
    if clean is None:
        return False, why, {}
    if len(clean) < 2 and not parts_of(row):
        return False, 'A split needs two lines or more.', {}

    when = _iso(next(e for e in _entries(plan['table'], user_id)
                     if str(e.get('id')) == str(current[0]['entry_id'])).get('date'))
    waiting = any(p['pending'] for p in current)
    changes: List[Dict[str, Any]] = []
    dates: Dict[int, set] = {}
    taken = _taken(user_id)
    keep: Dict[int, Dict[str, Any]] = {}
    # A payment filed as several things of one category (file_together) is put
    # back whole: none of its parts is what the one line now says.
    whole = [p['category_id'] for p in current]
    for p in current:
        if whole.count(p['category_id']) == 1:
            keep[p['category_id']] = p

    # New parts first. If one cannot be written, those that were go again and
    # the row is as it was found.
    written: Dict[int, Dict[str, Any]] = {}
    for cid, amount in clean:
        if cid in keep:
            continue
        part = _write_part(user_id, plan, when, cid, amount, 0, taken, changes, dates)
        if part is None:
            for done in written.values():
                _drop(user_id, plan, done, when, [], dates)
            _sync_mirrors(user_id, plan, dates)
            return False, 'One of the lines could not be saved. Nothing was changed.', {}
        written[cid] = part

    parts = []
    for cid, amount in clean:
        parts.append(written[cid] if cid in written
                     else _resize(user_id, plan, keep[cid], amount, when, 0, changes, dates))
    kept_ids = {str(p['entry_id']) for p in parts}
    dropped = [p for p in current if str(p['entry_id']) not in kept_ids]
    for p in dropped:
        _drop(user_id, plan, p, when, changes, dates)
    if dropped:
        # What someone was paying back for a part that is gone (payback.py).
        try:
            import payback
            payback.move_charge(user_id, plan['entry_type'], [p['entry_id'] for p in dropped], parts[0]['entry_id'])
        except Exception as e:
            log_warning(logger, TAG, f'user {user_id}: could not move what comes back: {e}')

    bulk_upsert_linked_transactions([dict(_row_fields(user_id, plan, parts),
                                          transaction_id=str(transaction_id))], user_id)
    _sync_mirrors(user_id, plan, dates)
    if remember is False:
        forget(user_id, row, plan)
    elif remember and len(clean) > 1:
        remember_split(user_id, row, plan, [cid for cid, _ in clean], rest)

    touched = set(dates) | {cid for cid, _ in clean}
    try:
        recalc(user_id, _since(user_id, plan['table'], when, touched),
               cards=_touches_card(user_id, plan, touched))
    except Exception as e:
        log_exception(logger, TAG, f'user {user_id}: recalculation after a split failed: {e}')
    log_info(logger, TAG, f'user {user_id}: transaction {transaction_id} now has {len(parts)} part(s)')
    return True, 'Recorded.', {
        'changes': changes,
        'confirmed': [{'table': plan['table'], 'category_id': p['category_id'], 'date': when,
                       'amount': p['amount'], 'entry_id': p['entry_id']} for p in parts] if waiting else []}


def confirm_parts(user_id: int, row: Dict[str, Any], entry_type: str) -> Tuple[bool, str, Optional[Dict[str, Any]]]:
    """
    A split applied on arrival, accepted as it stands. Nothing is learned:
    the memory is where the split came from.
    """
    plan = _plan(user_id, row)
    if plan is None or plan['entry_type'] != entry_type:
        return False, 'That entry is no longer there.', None
    changes = []
    for p in parts_of(row):
        entry = _patch(user_id, plan['table'], p['entry_id'], pending=0, auto_confirmed=0, processed=1)
        if entry is not None:
            changes.append(_change(plan['table'], entry))
    if not changes:
        return False, 'That entry is no longer there.', None
    return True, 'Recorded.', dict(changes[0], parts=changes, restored=None)


# ------------------------------------------------------------------- memory

def _keys(row: Dict[str, Any]) -> List[str]:
    """The names a merchant is remembered by, as the category memory has it."""
    out = []
    for key in (row.get('description'), row.get('merchant_name')):
        if key and key not in out:
            out.append(key)
    return out


def _direction(plan: Dict[str, Any]) -> str:
    return 'incoming' if plan['entry_type'] == 'income' else 'outgoing'


def _memory(user_id: int) -> List[Dict[str, Any]]:
    import redis_manager
    return redis_manager.get_table_cache('category_memory', user_id) or []


def remembered(user_id: int, row: Dict[str, Any], plan: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """
    This merchant's split: {'lines': [canonical category ids], 'rest': one of
    them}, or None.
    """
    rows = _memory(user_id)
    for key in _keys(row):
        for m in rows:
            if m.get('description') != key or m.get('category_type') != _direction(plan):
                continue
            saved = _json(m.get('split_lines'))
            if isinstance(saved, dict) and len(saved.get('lines') or []) > 1:
                return {'lines': [int(i) for i in saved['lines']], 'rest': int(saved.get('rest') or saved['lines'][-1])}
    return None


def remember_split(user_id: int, row: Dict[str, Any], plan: Dict[str, Any], category_ids: List[int],
                   rest: Any) -> None:
    """Save a merchant's split, unless it is the one already saved."""
    import redis_manager
    from bank_import import _canonical
    canon = [_canonical(user_id, plan['entry_type'], c) for c in category_ids]
    if any(c is None for c in canon) or len(set(canon)) != len(canon):
        # A card category with no budget category behind it has no name that
        # means anything on another account.
        return
    try:
        rest_at = [int(c) for c in category_ids].index(int(rest))
    except (TypeError, ValueError):
        rest_at = len(canon) - 1
    saved = {'lines': canon, 'rest': canon[rest_at]}
    before = remembered(user_id, row, plan)
    if before and sorted(before['lines']) == sorted(canon) and before['rest'] == saved['rest']:
        return
    rows = _memory(user_id)
    for key in _keys(row):
        hit = next((m for m in rows if m.get('description') == key and m.get('category_type') == _direction(plan)), None)
        if hit is not None:
            hit['split_lines'] = saved
        else:
            # A merchant with no remembered category needs one for its row to
            # exist; the first line is what a charge that cannot be split
            # falls back to.
            lowest = min([int(m.get('id') or 0) for m in rows] + [0])
            rows.append({'id': lowest - 1, 'user_id': user_id, 'merchant_id': None, 'description': key,
                         'category_id': canon[0], 'category_type': _direction(plan), 'account_id': None,
                         'times_confirmed': 1, 'split_lines': saved})
    redis_manager.set_table_cache('category_memory', user_id, rows, mark_dirty=True)


def forget(user_id: int, row: Dict[str, Any], plan: Dict[str, Any]) -> None:
    """Forget a merchant's split. Its remembered category stays."""
    import redis_manager
    rows = _memory(user_id)
    touched = False
    for m in rows:
        if (m.get('description') in _keys(row) and m.get('category_type') == _direction(plan)
                and m.get('split_lines') is not None):
            m['split_lines'] = None
            touched = True
    if touched:
        redis_manager.set_table_cache('category_memory', user_id, rows, mark_dirty=True)


# ----------------------------------------------------------------- proposing

def _forecast_amounts(user_id: int, table: str, when: str, category_ids: List[int],
                      consumed: Optional[Dict[str, Any]]) -> Dict[int, Dict[str, Any]]:
    """
    {category_id: {'amount', 'bill'}} of the forecast each line would use.
    `consumed`: a forecast the row has already taken, which counts as one of
    its own category's.
    """
    from bank_import import _parse
    from bucket_utils import find_next_bucket_for_category
    near = _near_bills(user_id, table, when)
    out: Dict[int, Dict[str, Any]] = {}
    for cid in category_ids:
        bill = _is_bill(table, cid, user_id)
        if consumed and int(consumed.get('category_id') or 0) == cid:
            f: Optional[Dict[str, Any]] = consumed
        else:
            f = near.get(cid) if bill else find_next_bucket_for_category(table, cid, user_id, as_of=_parse(when))
        amount = round(float((f or {}).get('amount') or 0), 2)
        out[cid] = {'amount': amount if amount > 0 else None, 'bill': bill}
    return out


def propose(user_id: int, row: Dict[str, Any], plan: Dict[str, Any],
            consumed: Optional[Dict[str, Any]] = None) -> Optional[Dict[str, Any]]:
    """
    What the merchant's remembered split makes of this charge:

        {'lines': [{'category_id', 'amount' or None}], 'rest': category_id,
         'apply': bool, 'single': category_id or None}

    Bills take their forecast. The line that takes the rest takes what is
    left; when that line is an allowance and there are others, they share it
    in proportion to what each planned, since the bank says nothing about
    which is which.

    apply is False - the lines are only offered - when something is missing:
    a line with no forecast to take its amount from, or nothing left for the
    last. 'single' names a line whose bill is exactly this charge: one bill
    paid on its own this time, not a split at all.

    None when nothing is remembered, or a category is no longer usable here.
    """
    from bank_import import _cents, _category_options, _iso
    from redis_crud import resolve_suggestion_for_entry
    saved = remembered(user_id, row, plan)
    when = _iso(row.get('date'))
    total = _cents(row.get('amount')) or 0
    if not saved or not when or total <= 0:
        return None
    allowed = {int(o['id']): o for o in _category_options(user_id, plan['table'], plan['credit_account_id'])}
    lines: List[int] = []
    rest = None
    for canonical in saved['lines']:
        cid = resolve_suggestion_for_entry(user_id, plan['entry_type'], plan['credit_account_id'], canonical)
        if not cid or int(cid) not in allowed or int(cid) in lines:
            return None
        if (allowed[int(cid)].get('name') or '').lower() == 'uncategorized':
            return None
        lines.append(int(cid))
        if canonical == saved['rest']:
            rest = int(cid)
    if rest is None:
        rest = lines[-1]
    known = _forecast_amounts(user_id, plan['table'], when, lines, consumed)
    cents = {cid: (_cents(k['amount']) if k['amount'] is not None else None) for cid, k in known.items()}
    for cid in lines:
        if known[cid]['bill'] and cents[cid] == total:
            return {'lines': [], 'rest': rest, 'apply': False, 'single': cid}

    complete = all(cents[cid] is not None for cid in lines if cid != rest or known[cid]['bill'])
    amounts: Dict[int, Optional[int]] = {}
    sharing = [c for c in lines if not known[c]['bill']] if not known[rest]['bill'] else [rest]
    fixed = [c for c in lines if c not in sharing]
    for cid in fixed:
        amounts[cid] = cents[cid]
    left = total - sum(cents[c] or 0 for c in fixed)
    if len(sharing) == 1:
        amounts[sharing[0]] = left if left > 0 else None
    else:
        planned = sum(cents[c] or 0 for c in sharing)
        if left > 0 and planned > 0 and all(cents[c] for c in sharing):
            running = 0
            for cid in [c for c in sharing if c != rest]:
                amounts[cid] = left * cents[cid] // planned
                running += amounts[cid]
            amounts[rest] = left - running
        else:
            complete = False
            for cid in sharing:
                amounts[cid] = None
    apply = complete and all((amounts.get(c) or 0) > 0 for c in lines)
    return {'lines': [{'category_id': c, 'amount': (amounts[c] / 100.0 if amounts.get(c) else None)} for c in lines],
            'rest': rest, 'apply': apply, 'single': None}


def from_amounts(user_id: int, row: Dict[str, Any], plan: Dict[str, Any],
                 consumed: Optional[Dict[str, Any]] = None) -> Optional[Dict[str, Any]]:
    """
    A split offered from the amounts alone: the nearby bills that add up to
    this charge to the cent, when exactly one set of them does. Offered, never
    applied - two bills can add up to a third by chance.
    """
    from bank_import import CANDIDATE_DAYS, _category_options, _cents, _iso
    when = _iso(row.get('date'))
    total = _cents(row.get('amount')) or 0
    if not when or total <= 0:
        return None
    table = plan['table']
    allowed = {int(o['id']) for o in _category_options(user_id, table, plan['credit_account_id'])}
    pool: Dict[int, int] = {}
    if consumed and consumed.get('category_id') is not None:
        pool[int(consumed['category_id'])] = _cents(consumed.get('amount')) or 0
    near = sorted(_near_bills(user_id, table, when).items(), key=lambda kv: _gap(kv[1], when) or 0)
    for cid, f in near:
        if (_gap(f, when) or 0) <= CANDIDATE_DAYS:
            pool.setdefault(cid, _cents(f.get('amount')) or 0)
    bills = [(c, a) for c, a in pool.items() if c in allowed and 0 < a < total and _is_bill(table, c, user_id)]
    bills = bills[:SUGGEST_FROM]
    found = None
    for size in range(2, SUGGEST_UP_TO + 1):
        for combo in combinations(bills, size):
            if sum(a for _, a in combo) == total:
                if found is not None:
                    return None
                found = combo
    if found is None:
        return None
    return {'lines': [{'category_id': c, 'amount': a / 100.0} for c, a in found], 'rest': found[-1][0],
            'apply': False, 'single': None}


def _claude(user_id: int):
    """The provider, when Claude may be asked for this person; else None."""
    try:
        from providers import get_enrichment_provider
        provider = get_enrichment_provider()
        if getattr(provider, 'name', '') == 'claude' and hasattr(provider, 'suggest_split') and provider.is_active(user_id):
            return provider
    except Exception as e:
        log_warning(logger, TAG, f'user {user_id}: could not tell whether AI is on: {e}')
    return None


def ask_claude(user_id: int, transaction_id: str) -> Optional[Dict[str, Any]]:
    """
    Claude's suggestion for a charge the editor has nothing to offer for:
    {'lines', 'rest'} as propose() returns them, or None. Offered, never
    applied, and nothing here writes.

    What is sent is the charge, the categories it may go to and the
    forecasts near it (claude_enrichment.suggest_split). The answer's
    categories are used; its amounts only where the budget has none better: a
    bill takes its own forecast, and the line that takes the rest is worked
    out, so the lines add up whatever the answer said.
    """
    from bank_import import (CANDIDATE_DAYS, _category_options, _cents, _ensure_hydrated, _flag, _iso)
    _ensure_hydrated(user_id)
    provider = _claude(user_id)
    row = _find_row(user_id, transaction_id)
    if provider is None or row is None or not row.get('imported_to_entry_id') or _flag(row.get('pending')):
        return None
    plan = _plan(user_id, row)
    current = _current(user_id, row, plan['table']) if plan else None
    if not current or len(current) > 1 or remembered(user_id, row, plan):
        return None
    table, when, total = plan['table'], _iso(row.get('date')), _cents(row.get('amount')) or 0
    if not when or total <= 1:
        return None
    options = [o for o in _category_options(user_id, table, plan['credit_account_id'])
               if (o.get('name') or '').strip().lower() != 'uncategorized']
    names = {int(o['id']): o['name'] for o in options}
    consumed = current[0].get('depleted_bucket')
    planned: Dict[int, Dict[str, Any]] = {}
    near = sorted(_near_bills(user_id, table, when).items(), key=lambda kv: _gap(kv[1], when) or 0)
    for cid, f in ([(int(consumed['category_id']), consumed)] if consumed and consumed.get('category_id') else []) + near:
        # A forecast moved on since is still the one it started as.
        if cid in names and cid not in planned and (_gap(f, when) or 0) <= CANDIDATE_DAYS:
            planned[cid] = {'name': names[cid], 'amount': round(float(f.get('amount') or 0), 2),
                            'date': _iso(f.get('original_date') or f.get('date'))}
    answer = provider.suggest_split(
        user_id, {'direction': _direction(plan), 'amount': total / 100.0, 'date': when,
                  'description': row.get('description') or row.get('merchant_name') or ''},
        [{'id': int(o['id']), 'name': o['name']} for o in options], list(planned.values())[:40])
    lines = [l for l in answer or [] if l['category_id'] in names][:MAX_PARTS]
    if len(lines) < 2:
        return None
    bill = {l['category_id']: _is_bill(table, l['category_id'], user_id) for l in lines}
    open_ended = [l['category_id'] for l in lines if not bill[l['category_id']]]
    rest = open_ended[-1] if open_ended else lines[-1]['category_id']
    cents: Dict[int, Optional[int]] = {}
    for l in lines:
        cid = l['category_id']
        own = _cents(planned[cid]['amount']) if bill[cid] and cid in planned else None
        cents[cid] = own or (_cents(l['amount']) if l['amount'] else None)
    left = total - sum(c or 0 for cid, c in cents.items() if cid != rest)
    if left <= 0:
        # More than the charge between them: the categories may still be
        # right, so they are offered with the amounts left to the person.
        cents = {cid: None for cid in cents}
    elif all(c for cid, c in cents.items() if cid != rest):
        cents[rest] = left
    else:
        cents[rest] = None
    return {'lines': [{'category_id': l['category_id'],
                       'amount': cents[l['category_id']] / 100.0 if cents[l['category_id']] else None} for l in lines],
            'rest': rest}


def apply_on_arrival(user_id: int, row: Dict[str, Any], plan: Dict[str, Any], proposal: Dict[str, Any],
                     taken: set) -> Optional[Dict[str, Any]]:
    """
    The importer's side: write a remembered split, waiting to be confirmed.
    Returns what the linked row should record, or None when it could not be
    written, for the importer to file the row as it files any other.
    """
    from bank_import import _iso
    clean, why = _clean(user_id, plan, round(float(row.get('amount') or 0), 2), proposal.get('lines'))
    if clean is None or len(clean) < 2:
        log_warning(logger, TAG, f"user {user_id}: remembered split not applied to "
                                 f"{row.get('transaction_id')}: {why}")
        return None
    when = _iso(row['date'])
    changes: List[Dict[str, Any]] = []
    dates: Dict[int, set] = {}
    parts: List[Dict[str, Any]] = []
    for cid, amount in clean:
        part = _write_part(user_id, plan, when, cid, amount, 1, taken, changes, dates)
        if part is None:
            for done in parts:
                _drop(user_id, plan, done, when, [], dates)
            _sync_mirrors(user_id, plan, dates)
            return None
        parts.append(part)
    _sync_mirrors(user_id, plan, dates)
    now = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    return dict(_row_fields(user_id, plan, parts), transaction_id=row['transaction_id'],
                imported_entry_type=plan['entry_type'], imported_at=now,
                custom_category_confidence='memory', custom_suggestion_at=now)


# ---------------------------------------------------------------- the editor

def describe(user_id: int, row: Dict[str, Any], table: str) -> List[Dict[str, Any]]:
    """A split row's lines, as the prompt shows them."""
    from bank_import import _category_names
    import payback
    names = _category_names(user_id, table)
    kind = str(row.get('imported_entry_type') or '')
    called = payback.labels(user_id)
    by_id = {str(e.get('id')): e for e in _entries(table, user_id)} if table == 'income_entries' else {}

    def for_what(entry_id):
        e = by_id.get(str(entry_id)) or {}
        return called.get(e.get('payback_entry') or e.get('payback_of')) or ''
    return [{'entry_id': p['entry_id'], 'category_id': p['category_id'],
             'category_name': names.get(p['category_id'], ''), 'amount': p['amount'], 'for': for_what(p['entry_id']),
             'back': payback.lines_for(user_id, kind, p['entry_id'])}
            for p in (_current(user_id, row, table) or [])]


def editor(user_id: int, transaction_id: str) -> Tuple[bool, str, Optional[Dict[str, Any]]]:
    """Everything the split editor needs for one bank row."""
    from bank_import import _choices, _ensure_hydrated, _flag, _iso
    _ensure_hydrated(user_id)
    row = _find_row(user_id, transaction_id)
    if row is None or not row.get('imported_to_entry_id') or _flag(row.get('pending')):
        return False, 'That bank transaction is not in your budget.', None
    plan = _plan(user_id, row)
    current = _current(user_id, row, plan['table']) if plan else None
    if not current:
        return False, 'That entry is no longer there.', None
    table = plan['table']
    total = round(float(row.get('amount') or 0), 2)
    when = _iso(next(e for e in _entries(table, user_id)
                     if str(e.get('id')) == str(current[0]['entry_id'])).get('date'))
    is_split = len(current) > 1
    saved = remembered(user_id, row, plan)
    offered = None
    if not is_split:
        consumed = current[0].get('depleted_bucket')
        offered = propose(user_id, row, plan, consumed) if saved else None
        if not offered or not offered['lines']:
            offered = from_amounts(user_id, row, plan, consumed)
    if is_split:
        lines = []
        for p in current:    # one line a category; several things of one are one line
            mine = next((x for x in lines if x['category_id'] == p['category_id']), None)
            if mine:
                mine['amount'] = round(mine['amount'] + p['amount'], 2)
            else:
                lines.append({'category_id': p['category_id'], 'amount': p['amount']})
        if len(lines) < 2:
            lines.append({'category_id': None, 'amount': None})
        rest = None
        if saved:
            from bank_import import _canonical
            rest = next((p['category_id'] for p in current
                         if _canonical(user_id, plan['entry_type'], p['category_id']) == saved['rest']), None)
    elif offered:
        lines, rest = offered['lines'], offered['rest']
    else:
        # The bill it was taken for, at what that bill was forecast to be.
        first, snap = current[0]['category_id'], current[0].get('depleted_bucket')
        guess = round(float(snap.get('amount') or 0), 2) if snap and _is_bill(table, first, user_id) else 0
        lines, rest = [{'category_id': first, 'amount': guess if 0 < guess < total else None},
                       {'category_id': None, 'amount': None}], None

    # What each category would settle, and the ones something else settled
    # already: choosing one of those counts it twice, which is worth a word.
    near = _near_bills(user_id, table, when)
    mine = {str(p['entry_id']) for p in current}
    paid: Dict[int, Dict[str, Any]] = {}
    for e in _entries(table, user_id):
        if _flag(e.get('is_bucket')) or e.get('category_id') is None or str(e.get('id')) in mine:
            continue
        gap = _gap({'date': e.get('date')}, when)
        if gap is None or gap > NEAR_DAYS:
            continue
        cid = int(e['category_id'])
        if cid not in paid or gap < paid[cid]['gap']:
            paid[cid] = {'gap': gap, 'amount': float(e.get('amount') or 0), 'date': _iso(e.get('date'))}
    consumed_by = {p['category_id'] for p in current if p.get('depleted_bucket')}
    choices = _choices(user_id, table, when, plan['credit_account_id'])
    for c in choices:
        cid = int(c['category_id'])
        c['bill'] = _is_bill(table, cid, user_id)
        if not c['bill']:
            continue
        f = near.get(cid)
        if f is not None and not c.get('forecast'):
            amount = float(f.get('amount') or 0)
            c['forecast'] = {'amount': amount, 'date': _iso(f.get('original_date') or f.get('date')),
                             'original': amount}
        if f is None and cid in paid and cid not in consumed_by:
            c['settled'] = {'amount': paid[cid]['amount'], 'date': paid[cid]['date']}
    return True, '', {
        'transaction_id': str(transaction_id), 'entry_type': plan['entry_type'], 'table': table,
        'credit_account_id': plan['credit_account_id'], 'description': row.get('description') or '',
        'merchant_name': row.get('merchant_name') or '', 'date': when, 'amount': total,
        'is_split': is_split, 'lines': lines, 'rest': rest, 'choices': choices,
        'remembered': saved is not None, 'waiting': any(p['pending'] for p in current),
        # Nothing of the person's own to go on: the page asks Claude, when
        # it is switched on, and fills the lines in if it answers first.
        'ask_claude': not is_split and saved is None and not offered and _claude(user_id) is not None}


def linked_entries(user_id: int) -> Dict[str, Dict[str, Dict[str, Any]]]:
    """
    {entry_type: {entry_id: {'transaction_id', 'parts', 'back'}}} for every
    entry the bank brought in that can be split - what the daily view puts its
    buttons on. back: somebody pays part of it back (payback.py).
    """
    import payback
    from bank_import import ENTRY_TABLES, PENDING_TABLES, _flag
    from bank_redis import get_linked_transactions
    out: Dict[str, Dict[str, Dict[str, Any]]] = {t: {} for t, table in ENTRY_TABLES.items() if table in PENDING_TABLES}
    rows = get_linked_transactions(user_id) or []
    back = payback.marked(user_id, rows)
    for r in rows:
        kind = str(r.get('imported_entry_type') or '')
        if kind not in out or _flag(r.get('pending')):
            continue
        ids = entry_ids(r)
        for i in ids:
            out[kind][str(i)] = {'transaction_id': str(r.get('transaction_id')), 'parts': len(ids),
                                 'back': payback.charge_key(kind, i) in back}
    return out
