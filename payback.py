"""
A bill, or one charge, paid back in part by someone else (1.76.0, 1.77.0).

A recurring expense can name payers: an income category the money comes back
into, and how much of each occurrence comes back - a share (50%) or a fixed
amount. The plan's own forecasts stay at the full cost, because that is what
leaves the account. Beside each, one forecast per payer of the money coming
back: on the same day, in the payer's category, with payback_of naming the
plan. Pet Camp on BA-01 is the case it was built for: $1,120 every six weeks,
half of it sent back by Venmo.

Such a forecast belongs to the plan, not to the category it sits in:

- it has no recurring_id, so the bank pull rolls it forward day by day, like a
  bill, until the money comes in (bank_import.defer_unmatched) - whatever kind
  of income the category is;
- it is left out of the category's own periods (Summary, late Variable
  income), and keeps no bucket record: records are keyed on (category, date)
  and would collide with the category's own;
- a payment into the category settles it when its amount is the closest of
  what is expected (bucket_utils.find_next_bucket_for_category), and settles
  it whole, like a bill.

When a bill's charge comes in, a share follows it: 50% of a $1,150 charge
expects $575 (follow_charge). Confirming the charge can say what is really
coming back (set_amounts). An allowance keeps its share of the plan - it is
spent in pieces - until confirmation says otherwise. Changing the plan redoes
the forecasts from today (sync_plan, called by generate_expense_entries);
removing a payer removes its forecasts from today on, and what is owed for an
earlier charge stays owed.

One charge can be paid back too, plan or no plan: $190.92 of groceries, $75 of
it from Natalie on Friday. Its forecast names the charge instead of a plan
(payback_entry, 'expense:<id>'), sits on the day it was promised for, and is
otherwise the same kind of thing in every way above. What a plan expects back
for a bill's charge is shown and changed in the same place, and once changed
there belongs to that charge (set_charge).
"""
import json
from datetime import date, timedelta
from typing import Any, Dict, List, Optional

from db_connections import get_db_pool
from log_config import get_logger, log_info, log_warning, log_exception

logger = get_logger(__name__)
TAG = 'PAYBACK'

TABLE = 'income_entries'
PLAN_TABLE = 'recurring_expense'
MAX_PAYERS = 5
KINDS = ('percent', 'fixed')
# What can be paid back, and the table each kind of charge is in.
CHARGES = {'expense': 'expense_entries', 'c_expense': 'c_expense_entries'}


# ------------------------------------------------------------------ helpers

def _iso(value) -> Optional[str]:
    if value is None or value == '':
        return None
    return str(value)[:10]


def _d(value) -> Optional[date]:
    s = _iso(value)
    try:
        return date.fromisoformat(s) if s else None
    except ValueError:
        return None


def _int(value) -> Optional[int]:
    try:
        return int(value) if value is not None and value != '' else None
    except (TypeError, ValueError):
        return None


def _money(value) -> float:
    try:
        return round(float(value or 0), 2)
    except (TypeError, ValueError):
        return 0.0


def _today(user_id: int) -> date:
    from bucket_confirmation import _user_today
    return _user_today(user_id)


def period_of(entry: Dict[str, Any]) -> Optional[str]:
    """The occurrence a forecast is for: where it started, else where it sits."""
    return _iso(entry.get('original_date')) or _iso(entry.get('date'))


def is_payback(entry: Optional[Dict[str, Any]]) -> bool:
    return bool(entry) and bool(entry.get('payback_entry') or _int(entry.get('payback_of')))


def _is_open(entry: Dict[str, Any]) -> bool:
    try:
        return int(entry.get('is_bucket') or 0) == 1
    except (TypeError, ValueError):
        return False


def _parse(value) -> List[Dict[str, Any]]:
    """A plan's payers, from what Redis or MySQL hold: a list, JSON text or nothing."""
    if value is None or value == '':
        return []
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except ValueError:
            return []
    if not isinstance(value, list):
        return []
    out = []
    for p in value:
        if not isinstance(p, dict):
            continue
        cid = _int(p.get('category_id'))
        kind = p.get('kind') if p.get('kind') in KINDS else None
        val = _money(p.get('value'))
        if cid and kind and val > 0:
            out.append({'category_id': cid, 'kind': kind, 'value': val})
    return out


def share(payer: Dict[str, Any], amount) -> float:
    """What a payer sends back of one occurrence costing amount."""
    if payer['kind'] == 'fixed':
        return _money(payer['value'])
    return round(_money(amount) * payer['value'] / 100.0, 2)


def _entries(user_id: int, table: str = TABLE) -> Optional[List[Dict[str, Any]]]:
    import redis_manager
    rows = redis_manager.get_table_cache(table, user_id)
    if rows is None:
        try:
            from bank_import import _ensure_hydrated
            _ensure_hydrated(user_id)
        except Exception as e:
            log_warning(logger, TAG, f'user {user_id}: could not hydrate: {e}')
        rows = redis_manager.get_table_cache(table, user_id)
    return rows


def _plans(user_id: int) -> List[Dict[str, Any]]:
    import redis_manager
    rows = redis_manager.get_table_cache(PLAN_TABLE, user_id)
    if rows is not None:
        return rows
    try:
        with get_db_pool().get_connection() as conn:
            cur = conn.cursor()
            cur.execute("SELECT id, category_id, amount, wage_bill, paybacks FROM recurring_expense WHERE user_id = %s",
                        (user_id,))
            cols = [c[0] for c in cur.description]
            rows = [dict(zip(cols, r)) for r in cur.fetchall()]
            cur.close()
            return rows
    except Exception as e:
        log_warning(logger, TAG, f'user {user_id}: could not read the plans: {e}')
        return []


def _plan(user_id: int, recurring_id) -> Optional[Dict[str, Any]]:
    rid = _int(recurring_id)
    if rid is None:
        return None
    return next((p for p in _plans(user_id) if _int(p.get('id')) == rid), None)


def payers(user_id: int, recurring_id) -> List[Dict[str, Any]]:
    """
    Who pays a plan back. A link added by a scheduled price change is made
    without them, and the links of one category pay back alike
    (share_with_chain), so a link with none of its own has its chain's.
    """
    plan = _plan(user_id, recurring_id)
    if not plan:
        return []
    own = _parse(plan.get('paybacks'))
    if own:
        return own
    cid = _int(plan.get('category_id'))
    for other in _plans(user_id):
        if _int(other.get('category_id')) == cid and _int(other.get('id')) != _int(recurring_id):
            theirs = _parse(other.get('paybacks'))
            if theirs:
                return theirs
    return []


def _income_names(user_id: int) -> Dict[int, str]:
    from redis_crud import _get_categories_from_redis
    return {int(c['id']): c.get('name') or '' for c in (_get_categories_from_redis('income_categories', user_id) or [])
            if c.get('id') is not None}


def _expense_names(user_id: int) -> Dict[int, str]:
    from redis_crud import _get_categories_from_redis
    return {int(c['id']): c.get('name') or '' for c in (_get_categories_from_redis('expense_categories', user_id) or [])
            if c.get('id') is not None}


def _forecast(rid: int, cid: int, when: str, amount: float, period: Optional[str] = None) -> Dict[str, Any]:
    return {'category_id': cid, 'date': when, 'original_date': period if period and period != when else None,
            'amount': amount, 'recurring_id': None, 'is_bucket': 1, 'original_amount': amount,
            'processed': 0, 'pending': 0, 'auto_confirmed': 0, 'is_auto_adjustment': 0,
            'payback_of': rid}


def _drop(user_id: int, ids: List[int]) -> None:
    """Remove forecasts from MySQL and the cache - one write, however many."""
    ids = [int(i) for i in ids if i is not None]
    if not ids:
        return
    import redis_manager
    real = [i for i in ids if i > 0]
    if real:
        with get_db_pool().get_connection() as conn:
            cur = conn.cursor()
            cur.execute(f"DELETE FROM income_entries WHERE id IN ({','.join(['%s'] * len(real))})", real)
            conn.commit()
            cur.close()
    rows = redis_manager.get_table_cache(TABLE, user_id)
    if rows is not None:
        gone = set(ids)
        redis_manager.set_table_cache(TABLE, user_id, [r for r in rows if _int(r.get('id')) not in gone],
                                      mark_dirty=False)


def _set_amount(user_id: int, entry: Dict[str, Any], amount: float) -> None:
    from redis_crud import update_entry
    update_entry(TABLE, entry['id'], {'amount': amount, 'original_amount': amount}, user_id)


def _bump(user_id: int) -> None:
    try:
        from app import _bump_data_version
        _bump_data_version(user_id)
    except Exception:
        pass


# ---------------------------------------------------------------- the plan

def clean(user_id: int, raw) -> (List[Dict[str, Any]], Optional[str]):
    """
    The payers a plan form sent, checked: each an income category of this
    person's, once, with a share of 1-100% or an amount above zero, and the
    shares together no more than the whole. Returns (payers, error).
    """
    if raw in (None, '', []):
        return [], None
    if isinstance(raw, str):
        try:
            raw = json.loads(raw)
        except ValueError:
            return [], 'The payers could not be read.'
    if not isinstance(raw, list):
        return [], 'The payers could not be read.'
    if len(raw) > MAX_PAYERS:
        return [], f'At most {MAX_PAYERS} people can pay a plan back.'
    names = _income_names(user_id)
    from redis_crud import _get_categories_from_redis
    cats = {int(c['id']): c for c in (_get_categories_from_redis('income_categories', user_id) or [])
            if c.get('id') is not None}
    out, seen, percent = [], set(), 0.0
    for p in raw:
        if not isinstance(p, dict):
            return [], 'The payers could not be read.'
        cid = _int(p.get('category_id'))
        if cid is None or cid not in names:
            return [], 'Choose an income category for each person paying back.'
        cat = cats.get(cid) or {}
        if int(cat.get('is_auto_adjustment') or 0) or cat.get('is_savings') or int(cat.get('is_system') or 0):
            return [], f'Money paid back cannot go into {names[cid]}.'
        if cid in seen:
            return [], f'{names[cid]} is listed twice.'
        seen.add(cid)
        kind = p.get('kind')
        if kind not in KINDS:
            return [], 'Say whether each person pays a share or an amount.'
        value = _money(p.get('value'))
        if value <= 0:
            return [], f'Enter how much comes back into {names[cid]}.'
        if kind == 'percent':
            if value > 100:
                return [], 'A share cannot be more than 100%.'
            percent += value
        out.append({'category_id': cid, 'kind': kind, 'value': value})
    if percent > 100:
        return [], 'The shares add up to more than 100%.'
    return out, None


def sync_plan(user_id: int, recurring_id, since=None) -> int:
    """
    Make the money-coming-back forecasts match the plan's own from since
    (today at the earliest) on: the old ones from then are dropped, and each
    open forecast of the plan gets one per payer. Earlier ones are left alone -
    they are owed for charges that have happened. Returns how many it made.
    """
    rid = _int(recurring_id)
    if rid is None:
        return 0
    today = _today(user_id)
    start = max(_d(since) or today, today).isoformat()
    incomes = _entries(user_id, TABLE)
    if incomes is None:
        log_warning(logger, TAG, f'user {user_id}: income not loaded; paybacks for plan {rid} not synced')
        return 0
    stale = [e.get('id') for e in incomes
             if _int(e.get('payback_of')) == rid and _is_open(e) and (period_of(e) or '') >= start]
    plan_payers = payers(user_id, rid)
    # Paid ahead of the bill: that half has come, and is not expected again.
    come = {(int(e['category_id']), period_of(e)) for e in incomes
            if _int(e.get('payback_of')) == rid and not _is_open(e)}
    made = []
    if plan_payers:
        names = _income_names(user_id)
        plan_payers = [p for p in plan_payers if p['category_id'] in names]
        for b in _entries(user_id, 'expense_entries') or []:
            if _int(b.get('recurring_id')) != rid or not _is_open(b):
                continue
            period = period_of(b)
            if not period or period < start:
                continue
            planned = _money(b.get('original_amount') if b.get('original_amount') is not None else b.get('amount'))
            for p in plan_payers:
                amount = share(p, planned)
                if amount > 0 and (p['category_id'], period) not in come:
                    made.append(_forecast(rid, p['category_id'], _iso(b.get('date')), amount, period))
    try:
        _drop(user_id, stale)
        if made:
            from redis_crud import bulk_add_entries
            bulk_add_entries(TABLE, made, user_id)
    except Exception as e:
        log_exception(logger, TAG, f'user {user_id}: syncing paybacks for plan {rid} failed: {e}')
        return 0
    if stale or made:
        log_info(logger, TAG, f'user {user_id}: plan {rid} from {start}: dropped {len(stale)}, made {len(made)}')
    return len(made)


def drop_plan(user_id: int, recurring_id) -> None:
    """A plan deleted: its paybacks from today on go; earlier ones stay owed."""
    rid = _int(recurring_id)
    if rid is None:
        return
    start = _today(user_id).isoformat()
    incomes = _entries(user_id, TABLE) or []
    _drop(user_id, [e.get('id') for e in incomes
                    if _int(e.get('payback_of')) == rid and _is_open(e) and (period_of(e) or '') >= start])


# ------------------------------------------------------------ an occurrence

def _pairs(user_id: int, rid: int, period: str, incomes=None) -> Dict[int, Dict[str, Any]]:
    """The open forecasts coming back for one occurrence, by payer category."""
    out = {}
    for e in incomes if incomes is not None else (_entries(user_id, TABLE) or []):
        if _int(e.get('payback_of')) == rid and _is_open(e) and period_of(e) == period:
            out[int(e['category_id'])] = e
    return out


def _bill_plan(user_id: int, bill: Dict[str, Any]):
    rid = _int(bill.get('recurring_id'))
    plan = _plan(user_id, rid) if rid is not None else None
    return rid, plan, (payers(user_id, rid) if plan else [])


def follow_charge(user_id: int, bill: Dict[str, Any], amount) -> None:
    """
    A bill's charge came in: each share follows what it really cost. A fixed
    amount stays as it was; an allowance is spent in pieces, so its share of
    the plan stands until confirmation says otherwise.

    Only what is still expected is changed. Every open forecast of a plan has
    its halves from the day the payer was named, so one that is not there has
    come already or was dismissed. On BA-01 a half sent two days before the
    camp charged was expected all over again, because it was made anew here
    (2026-12-12).
    """
    try:
        rid, plan, plan_payers = _bill_plan(user_id, bill)
        if not plan_payers or not int(plan.get('wage_bill') or 0):
            return
        period = period_of(bill)
        pairs = _pairs(user_id, rid, period)
        for p in plan_payers:
            if p['kind'] != 'percent':
                continue
            want = share(p, amount)
            have = pairs.get(p['category_id'])
            if have is not None and _money(have.get('amount')) != want:
                _set_amount(user_id, have, want)
        log_info(logger, TAG, f'user {user_id}: plan {rid} {period} charged {amount}; shares follow')
    except Exception as e:
        log_exception(logger, TAG, f'user {user_id}: following the charge for {bill.get("id")} failed: {e}')


def reset_occurrence(user_id: int, bill: Dict[str, Any]) -> None:
    """The charge was moved off the bill: its shares go back to the plan's."""
    try:
        rid, plan, plan_payers = _bill_plan(user_id, bill)
        if not plan_payers:
            return
        period = period_of(bill)
        planned = _money(bill.get('original_amount') if bill.get('original_amount') is not None else plan.get('amount'))
        pairs = _pairs(user_id, rid, period)
        come = {int(e['category_id']) for e in _entries(user_id, TABLE) or []
                if _int(e.get('payback_of')) == rid and not _is_open(e) and period_of(e) == period}
        for p in plan_payers:
            have, amount = pairs.get(p['category_id']), share(p, planned)
            if have is not None:
                if _money(have.get('amount')) != amount:
                    _set_amount(user_id, have, amount)
            elif amount > 0 and p['category_id'] not in come and int(plan.get('wage_bill') or 0):
                from redis_crud import add_entry
                add_entry(TABLE, _forecast(rid, p['category_id'], max(_iso(bill.get('date')) or period, _today(user_id).isoformat()),
                                           amount, period), user_id)
    except Exception as e:
        log_exception(logger, TAG, f'user {user_id}: resetting paybacks for {bill.get("id")} failed: {e}')


def drop_occurrence(user_id: int, bill: Dict[str, Any]) -> None:
    """The bill did not happen, so nothing comes back for it."""
    try:
        rid = _int(bill.get('recurring_id'))
        if rid is None:
            return
        _drop(user_id, [e.get('id') for e in _pairs(user_id, rid, period_of(bill)).values()])
    except Exception as e:
        log_exception(logger, TAG, f'user {user_id}: dropping paybacks for {bill.get("id")} failed: {e}')


def for_bill(user_id: int, bill: Optional[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    What is expected back for the occurrence a charge paid, for the
    confirmation: one line per payer whose money has not come, with what is
    forecast now.
    """
    if not bill:
        return []
    rid, plan, plan_payers = _bill_plan(user_id, bill)
    if not plan_payers:
        return []
    period = period_of(bill)
    pairs = _pairs(user_id, rid, period)
    names = _income_names(user_id)
    out = []
    for p in plan_payers:
        have = pairs.get(p['category_id'])
        if have is None:
            continue
        out.append({'category_id': p['category_id'], 'name': names.get(p['category_id'], ''),
                    'amount': _money(have.get('amount')), 'date': _iso(have.get('date')),
                    'kind': p['kind'], 'value': p['value'],
                    'recurring_id': rid, 'period': period})
    return out


def set_amounts(user_id: int, bill: Dict[str, Any], amounts: Dict[Any, Any]) -> None:
    """
    What the person says is really coming back for one occurrence. Nothing
    (0) removes the forecast; a payer with none gets one, on the bill's day.
    """
    rid, plan, plan_payers = _bill_plan(user_id, bill)
    if not plan_payers:
        return
    period = period_of(bill)
    when = _iso(bill.get('date')) or period
    pairs = _pairs(user_id, rid, period)
    allowed = {p['category_id'] for p in plan_payers}
    from redis_crud import add_entry
    for key, value in (amounts or {}).items():
        cid = _int(key)
        if cid not in allowed:
            continue
        amount = max(_money(value), 0.0)
        have = pairs.get(cid)
        if have is not None:
            if amount <= 0:
                _drop(user_id, [have.get('id')])
            elif _money(have.get('amount')) != amount:
                _set_amount(user_id, have, amount)
        elif amount > 0:
            # The money is expected after the charge, not before it.
            add_entry(TABLE, _forecast(rid, cid, max(when, _today(user_id).isoformat()), amount, period), user_id)
    _bump(user_id)


# ---------------------------------------------------------------- one charge

def charge_key(entry_type: str, entry_id) -> str:
    return f'{entry_type}:{_int(entry_id)}'


def _charge(user_id: int, entry_type: str, entry_id):
    """The entry of a charge that has happened, or None."""
    table, eid = CHARGES.get(entry_type), _int(entry_id)
    if table is None or eid is None:
        return None
    entry = next((e for e in _entries(user_id, table) or [] if _int(e.get('id')) == eid), None)
    return entry if entry is not None and not _is_open(entry) else None


def _settled_bill(user_id: int, entry_type: str, entry_id) -> Optional[Dict[str, Any]]:
    """
    The bill's forecast a charge paid, when its plan is one people pay back.
    Not an allowance: that share is for the whole period, not for one of the
    charges in it.
    """
    if entry_type != 'expense':
        return None
    from bank_redis import get_linked_transactions
    import bank_split
    for row in get_linked_transactions(user_id) or []:
        if str(row.get('imported_entry_type') or '') != entry_type:
            continue
        parts = bank_split.parts_of(row) or [{'entry_id': row.get('imported_to_entry_id'),
                                              'depleted_bucket': row.get('depleted_bucket')}]
        part = next((p for p in parts if _int(p.get('entry_id')) == _int(entry_id)), None)
        if part is None:
            continue
        snap = bank_split._json(part.get('depleted_bucket'))
        if not isinstance(snap, dict):
            return None
        rid, plan, plan_payers = _bill_plan(user_id, snap)
        return snap if plan_payers and int(plan.get('wage_bill') or 0) else None
    return None


def _coming_back(user_id: int, entry_type: str, entry_id, plan: bool = True) -> List[Dict[str, Any]]:
    """Every entry of money back for one charge, expected or come; plan=False
    leaves out what its plan expects."""
    key = charge_key(entry_type, entry_id)
    bill = _settled_bill(user_id, entry_type, entry_id) if plan else None
    rid, period = (_int(bill.get('recurring_id')), period_of(bill)) if bill else (None, None)
    return [e for e in _entries(user_id, TABLE) or []
            if e.get('payback_entry') == key
            or (rid is not None and _int(e.get('payback_of')) == rid and period_of(e) == period)]


def lines_for(user_id: int, entry_type: str, entry_id, plan: bool = True) -> List[Dict[str, Any]]:
    """One line per payer of a charge, as the pages show them."""
    if entry_type not in CHARGES:
        return []
    names = _income_names(user_id)
    out = [{'category_id': int(e['category_id']), 'name': names.get(int(e['category_id']), ''),
            'amount': _money(e.get('amount')), 'date': _iso(e.get('date')), 'received': not _is_open(e)}
           for e in _coming_back(user_id, entry_type, entry_id, plan)]
    return sorted(out, key=lambda x: (not x['received'], x['date'] or '', x['name']))


def charge(user_id: int, entry_type: str, entry_id):
    """Everything the "Paid back" dialog needs for one charge: (ok, message, item)."""
    entry = _charge(user_id, entry_type, entry_id)
    if entry is None:
        return False, 'That entry is no longer there.', None
    return True, '', {'entry_type': entry_type, 'entry_id': _int(entry_id),
                      'name': _charge_names(user_id, entry_type).get(_int(entry.get('category_id')), ''),
                      'amount': _money(entry.get('amount')), 'date': _iso(entry.get('date')),
                      'today': _today(user_id).isoformat(),
                      'lines': lines_for(user_id, entry_type, entry_id)}


def set_charge(user_id: int, entry_type: str, entry_id, raw):
    """
    Who pays one charge back, how much and when: raw is the whole list,
    [{category_id, kind, value, date}], so a payer left out is expected no
    longer. Money that has come is not touched. Returns (ok, message, the day
    the totals have to be worked out from, or None when nothing changed).
    """
    entry = _charge(user_id, entry_type, entry_id)
    if entry is None:
        return False, 'That entry is no longer there.', None
    if raw not in (None, '', []) and not isinstance(raw, list):
        return False, 'The payers could not be read.', None
    wanted, error = clean(user_id, raw)
    if error:
        return False, error, None
    total, today = _money(entry.get('amount')), _today(user_id).isoformat()
    existing = _coming_back(user_id, entry_type, entry_id)
    names = _income_names(user_id)
    have: Dict[int, Dict[str, Any]] = {}
    extra = []
    for e in existing:
        if not _is_open(e):
            continue
        if int(e['category_id']) in have:
            extra.append(e)
        else:
            have[int(e['category_id'])] = e

    lines = []
    for p, sent in zip(wanted, raw or []):
        when = _d(sent.get('date'))
        mine = have.get(p['category_id'])
        if when is None:
            return False, f"Pick the day {names[p['category_id']]} pays it back.", None
        when = when.isoformat()
        if when < today and not (mine and _iso(mine.get('date')) == when):
            return False, f"Pick today or a later day for {names[p['category_id']]}.", None
        amount = share(p, total)
        if amount <= 0:
            return False, f"Enter how much comes back into {names[p['category_id']]}.", None
        lines.append((p['category_id'], amount, when))
    come = sum(_money(e.get('amount')) for e in existing if not _is_open(e))
    if round(sum(a for _, a, _ in lines) + come, 2) > total + 0.005:
        return False, 'That is more than the charge itself.', None

    from redis_crud import add_entry, update_entry
    key = charge_key(entry_type, entry_id)
    touched = []
    keep = {cid for cid, _, _ in lines}
    gone = extra + [e for cid, e in have.items() if cid not in keep]
    if gone:
        _drop(user_id, [e.get('id') for e in gone])
        touched += [_iso(e.get('date')) for e in gone]
    for cid, amount, when in lines:
        mine = have.get(cid)
        if mine is not None and _money(mine.get('amount')) == amount and _iso(mine.get('date')) == when:
            continue
        fields = {'date': when, 'original_date': None, 'amount': amount, 'original_amount': amount,
                  'payback_of': None, 'payback_entry': key}
        if mine is not None:
            # A plan's half changed here is this charge's from now on, so
            # saving the plan again does not put its own figure back.
            if not update_entry(TABLE, mine['id'], fields, user_id):
                return False, 'That could not be saved.', None
            touched += [_iso(mine.get('date')), when]
        else:
            if not add_entry(TABLE, dict(_forecast(None, cid, when, amount), **fields), user_id):
                return False, 'That could not be saved.', None
            touched.append(when)
    since = min([d for d in touched if d], default=None)
    log_info(logger, TAG, f'user {user_id}: {key} has {len(lines)} payer(s), {len(gone)} removed')
    return True, 'Saved.', since


def move_charge(user_id: int, entry_type: str, old_ids, new_id) -> None:
    """
    A charge split again: what was to come back for a part that is gone comes
    back for the one that is left, into the same line when there is one.
    """
    keys = {charge_key(entry_type, i) for i in old_ids}
    new = charge_key(entry_type, new_id)
    if entry_type not in CHARGES or not keys:
        return
    from redis_crud import update_entry
    rows = [e for e in _entries(user_id, TABLE) or [] if e.get('payback_entry') in keys]
    for e in rows:
        there = next((x for x in _entries(user_id, TABLE) or []
                      if x.get('payback_entry') == new and _is_open(x) and _is_open(e)
                      and x.get('category_id') == e.get('category_id')), None)
        if there is None:
            update_entry(TABLE, e['id'], {'payback_entry': new}, user_id)
        else:
            _set_amount(user_id, there, _money(_money(there.get('amount')) + _money(e.get('amount'))))
            _drop(user_id, [e.get('id')])


def marked(user_id: int, rows) -> set:
    """Which of the bank's entries someone pays back, as charge keys - for the
    daily view's button. rows: the linked transactions."""
    import bank_split
    incomes = [e for e in _entries(user_id, TABLE) or [] if is_payback(e)]
    out = {e['payback_entry'] for e in incomes if e.get('payback_entry')}
    halves = {(_int(e.get('payback_of')), period_of(e)) for e in incomes if _int(e.get('payback_of'))}
    if not halves:
        return out
    bills = {_int(p.get('id')) for p in _plans(user_id) if int(p.get('wage_bill') or 0)}
    for r in rows or []:
        if str(r.get('imported_entry_type') or '') != 'expense':
            continue
        for p in bank_split.parts_of(r) or [{'entry_id': r.get('imported_to_entry_id'),
                                             'depleted_bucket': r.get('depleted_bucket')}]:
            snap = bank_split._json(p.get('depleted_bucket'))
            if isinstance(snap, dict) and _int(snap.get('recurring_id')) in bills \
                    and (_int(snap.get('recurring_id')), period_of(snap)) in halves:
                out.add(charge_key('expense', p.get('entry_id')))
    return out


# ------------------------------------------------------------ money coming in

# What a transfer may arrive short by: Venmo, Cash App and PayPal keep up to
# 1.75% of an instant one. $560 sent on BA-01 came in as $550.20.
FEE = 0.0175
NEAR_DAYS = 15      # how far ahead something planned can be what was paid for
MAX_TOGETHER = 8    # paybacks considered for one payment, the nearest first


def _miss(expected: float, came: float) -> Optional[float]:
    """How far a payment is from being exactly this, the fee allowed for, in
    dollars; None when it is something else."""
    short = round(expected - came, 2)
    if abs(short - round(expected * FEE, 2)) <= 0.02:
        return 0.0
    if abs(short) <= 1.0 or 0 < short <= expected * FEE:
        return abs(short)
    return None


def settles(user_id: int, category_id, amount, when) -> List[Dict[str, Any]]:
    """
    What a payment into an income category pays, when money is expected back
    there: one payback, or several things at once - $485 is the month's $410
    and the $75 for groceries. Empty when it is the category's own business.

    One thing it is exactly, or that less a transfer fee, comes before any sum;
    a sum has to be as exact, and has a payback in it; after that, the payback
    it is closest to (bucket_utils.find_next_bucket_for_category).
    """
    from itertools import combinations
    from bucket_utils import find_next_bucket_for_category
    cid, came, day = _int(category_id), _money(amount), _d(when)
    if cid is None or came <= 0 or day is None:
        return []
    horizon = (day + timedelta(days=NEAR_DAYS)).isoformat()
    back = [e for e in _entries(user_id, TABLE) or []
            if is_payback(e) and _is_open(e) and _int(e.get('category_id')) == cid and _money(e.get('amount')) > 0
            and (e.get('payback_entry') or (period_of(e) or '') <= horizon)]
    if not back:
        return []
    back = sorted(back, key=lambda e: (period_of(e) or '', _int(e.get('id')) or 0))[:MAX_TOGETHER]
    own = find_next_bucket_for_category(TABLE, cid, user_id, as_of=day)
    if own is not None and (_iso(own.get('date')) or '') > horizon:
        own = None
    open_ones = ([own] if own is not None else []) + back

    def best(sets):
        fits = [(m, len(s), i, s) for i, s in enumerate(sets)
                for m in [_miss(_money(sum(_money(e.get('amount')) for e in s)), came)] if m is not None]
        return list(min(fits, key=lambda f: f[:3])[3]) if fits else None

    one = best([(e,) for e in open_ones])
    if one is not None:
        return one if is_payback(one[0]) else []
    several = best([s for n in range(2, len(open_ones) + 1) for s in combinations(open_ones, n)])
    if several is not None:
        return several
    closest = find_next_bucket_for_category(TABLE, cid, user_id, as_of=day, amount=came)
    return [closest] if is_payback(closest) else []


def drop_doubled(user_id: int) -> Optional[str]:
    """
    Take out a share that is expected although it has come. 1.76 expected one
    again when it was paid before its bill was charged (follow_charge). What
    the payment settled is written on its bank row, occurrence and all, so
    this is not a guess. Returns the first day that changed, or None.
    """
    from bank_redis import get_linked_transactions
    import bank_split
    incomes = _entries(user_id, TABLE) or []
    by_id = {_int(e.get('id')): e for e in incomes}
    gone = []
    for row in get_linked_transactions(user_id) or []:
        if str(row.get('imported_entry_type') or '') != 'income':
            continue
        for p in bank_split.parts_of(row) or [{'entry_id': row.get('imported_to_entry_id'),
                                               'depleted_bucket': row.get('depleted_bucket')}]:
            snap, came = bank_split._json(p.get('depleted_bucket')), by_id.get(_int(p.get('entry_id')))
            if not isinstance(snap, dict) or came is None or _is_open(came) or not _int(snap.get('payback_of')) \
                    or _int(came.get('payback_of')) != _int(snap.get('payback_of')) \
                    or _int(came.get('category_id')) != _int(snap.get('category_id')):
                continue
            period = period_of(snap)
            gone += [e for e in incomes if _is_open(e) and _int(e.get('payback_of')) == _int(snap.get('payback_of'))
                     and _int(e.get('category_id')) == _int(snap.get('category_id')) and period_of(e) == period]
            if period and period_of(came) != period:
                from redis_crud import update_entry
                update_entry(TABLE, came['id'], {'original_date': period}, user_id)
    if not gone:
        return None
    _drop(user_id, [e.get('id') for e in gone])
    log_info(logger, TAG, f'user {user_id}: {len(gone)} share(s) expected again after they came, dropped')
    return min(d for d in (_iso(e.get('date')) for e in gone) if d)


# ------------------------------------------------------- for other screens

def _charge_names(user_id: int, entry_type: str) -> Dict[int, str]:
    if entry_type == 'expense':
        return _expense_names(user_id)
    import redis_manager
    return {int(c['id']): c.get('name') or '' for c in redis_manager.get_table_cache('c_expense_categories', user_id) or []
            if c.get('id') is not None}


def labels(user_id: int) -> Dict[Any, str]:
    """
    {plan id or charge key: the name of what it pays for}, for "back from Pet
    Camp". A charge goes by the category it is filed under now.
    """
    names = _expense_names(user_id)
    out = {}
    for p in _plans(user_id):
        rid, cid = _int(p.get('id')), _int(p.get('category_id'))
        if rid is not None:
            out[rid] = names.get(cid) or p.get('category_name') or ''
    keys = {e['payback_entry'] for e in _entries(user_id, TABLE) or [] if e.get('payback_entry')}
    for kind, table in CHARGES.items():
        ids = {_int(k.split(':', 1)[1]) for k in keys if k.startswith(kind + ':')}
        if ids:
            cats = _charge_names(user_id, kind)
            for e in _entries(user_id, table) or []:
                if _int(e.get('id')) in ids:
                    out[charge_key(kind, e['id'])] = cats.get(_int(e.get('category_id')), '')
    return out


def plans_paid_into(user_id: int, income_category_id) -> List[str]:
    """The names of the plans whose money comes back into a category."""
    cid = _int(income_category_id)
    names = _expense_names(user_id)
    out = []
    for p in _plans(user_id):
        if any(x['category_id'] == cid for x in _parse(p.get('paybacks'))):
            name = names.get(_int(p.get('category_id'))) or p.get('category_name') or 'a plan'
            if name not in out:
                out.append(name)
    return out


def forget_category(user_id: int, income_category_id) -> None:
    """An income category deleted: no plan pays back into it any more."""
    import redis_manager
    cid = _int(income_category_id)
    rows = redis_manager.get_table_cache(PLAN_TABLE, user_id)
    if rows is None:
        return
    changed = False
    for p in rows:
        listed = _parse(p.get('paybacks'))
        kept = [x for x in listed if x['category_id'] != cid]
        if len(kept) != len(listed):
            p['paybacks'] = kept or None
            changed = True
    if changed:
        redis_manager.set_table_cache(PLAN_TABLE, user_id, rows, mark_dirty=True)


def share_with_chain(user_id: int, category_id, recurring_id, plan_payers) -> None:
    """
    A category with scheduled changes is a chain of links (app.py,
    _recurring_chain), and they all pay back alike: the payers saved on one
    are saved on the others, whose forecasts are redone from today here. The
    edited link's own are redone when its forecasts are regenerated.
    """
    import redis_manager
    rows = redis_manager.get_table_cache(PLAN_TABLE, user_id)
    if rows is None:
        return
    rid, cid = _int(recurring_id), _int(category_id)
    others = []
    for p in rows:
        if _int(p.get('category_id')) == cid and _int(p.get('id')) != rid:
            p['paybacks'] = plan_payers or None
            others.append(_int(p.get('id')))
    if not others:
        return
    redis_manager.set_table_cache(PLAN_TABLE, user_id, rows, mark_dirty=True)
    for other in others:
        sync_plan(user_id, other)
