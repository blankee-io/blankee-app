# Redis Key Reference

All Redis keys used by the application. Keys are scoped per user unless noted otherwise.

**Version prefix**: `v1`  
**Default TTL**: 604800 seconds (7 days)

---

## User Data Keys

These keys are hydrated from MySQL when a user becomes active, and flushed back to MySQL by the background flush worker every 15 seconds.

A user's lists live for `CACHE_TTL` (600s) from their last refresh - longer than a hydrated user can go without one. A write never starts a list from nothing: `redis_manager.list_for_write` loads a missing key from MySQL first (or refuses the write), because a list holding only the new row is, to the flush, the user's whole table.

| Key Pattern | Type | Description |
|-------------|------|-------------|
| `users:v1:{user_id}` | STRING (JSON object) | User profile and preferences |
| `income_categories:v1:{user_id}` | STRING (JSON array) | Income category definitions |
| `income_category_groups:v1:{user_id}` | STRING (JSON array) | Income category groups |
| `expense_categories:v1:{user_id}` | STRING (JSON array) | Expense category definitions |
| `expense_category_groups:v1:{user_id}` | STRING (JSON array) | Expense category groups |
| `c_expense_category_groups:v1:{user_id}` | STRING (JSON array) | Credit account expense category groups (mirrors expense_category_groups via source_group_id) |
| `income_entries:v1:{user_id}` | STRING (JSON array) | All income entries. `payback_of` names the recurring_expense a forecast of money coming back is for, `payback_entry` the one charge (payback.py) |
| `expense_entries:v1:{user_id}` | STRING (JSON array) | All expense entries |
| `recurring_income:v1:{user_id}` | STRING (JSON array) | Recurring income templates |
| `recurring_expense:v1:{user_id}` | STRING (JSON array) | Recurring expense templates. `paybacks` lists who pays part of each occurrence back (payback.py) |
| `recurring_c_expense:v1:{user_id}` | STRING (JSON array) | Recurring credit expense templates |
| `recurring_income_buckets:v1:{user_id}` | STRING (JSON array) | Bucket records for recurring income |
| `recurring_expense_buckets:v1:{user_id}` | STRING (JSON array) | Bucket records for recurring expenses |
| `recurring_c_expense_buckets:v1:{user_id}` | STRING (JSON array) | Bucket records for recurring credit expenses |
| `starting_balance:v1:{user_id}` | STRING (JSON array) | User's starting balance |
| `totals_remainders:v1:{user_id}` | STRING (JSON array) | Weekly aggregated totals and remainders |
| `totals_remainders_d:v1:{user_id}` | STRING (JSON array) | Daily aggregated totals and remainders |
| `totals_remainders_m:v1:{user_id}` | STRING (JSON array) | Monthly aggregated totals and remainders |
| `savings_entries:v1:{user_id}` | STRING (JSON array) | Savings balance entries |
| `savings_adjustments:v1:{user_id}` | STRING (JSON array) | Bank balance adjustments for savings (from the bank provider) |
| `credit_accounts:v1:{user_id}` | STRING (JSON array) | Credit cards and lines of credit |
| `c_expense_categories:v1:{user_id}` | STRING (JSON array) | Credit account expense categories |
| `c_expense_entries:v1:{user_id}` | STRING (JSON array) | Credit account expense entries |
| `c_payment_entries:v1:{user_id}` | STRING (JSON array) | Credit account payment entries |
| `c_a_balances:v1:{user_id}` | STRING (JSON array) | Credit account weekly balances |
| `c_a_balances_d:v1:{user_id}` | STRING (JSON array) | Credit account daily balances |
| `c_a_balances_m:v1:{user_id}` | STRING (JSON array) | Credit account monthly balances |
| `buds:v1:{user_id}` | STRING (JSON array) | Budget projects |
| `bud_items:v1:{user_id}` | STRING (JSON array) | Budget project line items |
| `notifications:v1:{user_id}` | STRING (JSON array) | User notifications |
| `password_resets:v1:{user_id}` | STRING (JSON array) | Password reset tokens |
| `recurring_mismatches:v1:{user_id}` | STRING (JSON array) | Detected recurring bill/wage mismatches from provider enrichment |
| `recurring_suggestions:v1:{user_id}` | STRING (JSON array) | Suggestion rows. Suggested recurring stores its "Not recurring" answers here: transaction_id is the bank group key (`bank|kind|card|place|cents`), category_id a negative hash of it |
| `setup_state:v1:{user_id}` | STRING (JSON object) | Profile setup wizard state |
| `loaf_baskets:v1:{user_id}` | STRING (JSON array) | Loaf: PTO/UTO baskets. Hydrate-only - written MySQL-first by loaf_data.py, never flushed |
| `loaf_entries:v1:{user_id}` | STRING (JSON array) | Loaf: booked time off. Hydrate-only, as above |
| `loaf_projection:v1:{user_id}` | STRING (JSON object) | Loaf: the computed hours-left series, per basket. Not a table - dropped on any Loaf write |

---

## Bank Link Keys

| Key Pattern | Type | Description |
|-------------|------|-------------|
| `linked_provider_profiles:v1:{user_id}` | STRING (JSON array) | Bank-provider profile reference (which provider, and its handle for this user) |
| `linked_connections:v1:{user_id}` | STRING (JSON array) | Bank connections (institution, status) |
| `linked_accounts:v1:{user_id}` | STRING (JSON array) | Individual linked bank accounts |
| `linked_transactions:v1:{user_id}` | STRING (JSON array) | Imported bank transactions, with provider enrichment fields. `split_parts` lists the entries a split row became (bank_split.py) |
| `bank_history:v1:{user_id}` | STRING (JSON object) | The last 87 days of posted bank transactions, for Suggested recurring only - never imported. Redis only, no MySQL table; read once (two requests), again when an account is added; TTL 120 days (bank_history.py) |
| `bank_history_fetching:{user_id}` | STRING | Set while a background history fetch runs; TTL 600 s |
| `category_memory:v1:{user_id}` | STRING (JSON array) | Category memory — maps merchant/description to budget categories. `split_lines` is the split remembered for a merchant |
| `bank_last_txn_date:v1:{user_id}` | STRING | Cached latest posted transaction date; also the entry-locking cutoff |

---

## System / Control Keys

| Key Pattern | Type | TTL | Description |
|-------------|------|-----|-------------|
| `dirty_tables:{user_id}` | SET | 7 days | Table names that have been modified in Redis and need flushing to MySQL |
| `pending_deletes:{table_name}:{user_id}` | SET | 7 days | IDs of records deleted in Redis, pending MySQL deletion during flush |
| `flush_lock:{user_id}` | STRING (lock token) | 300s | Held by every flush of one of the user's tables (`_flush_table_to_mysql`), so the worker in each process, a request's forced flush and dehydration never flush one user at once. A flush that waits 30s for it is deferred and its table left dirty |
| `seeded:{table}:{user_id}` | STRING ("1") | `CACHE_TTL` - 30s, never past its list | Says the list was loaded from MySQL (hydration, or a write's load of a missing key). Only for the tables whose flush deletes what the list lacks (`SEEDED_TABLES`: the recurring tables and their bucket records, `c_payment_entries`, the three category-group tables, `savings_adjustments`). A list without one was started from nothing, and the flush puts back the MySQL rows it lacks - all but pending deletes - before it deletes anything |
| `temp_ids:{recurring_table}:{user_id}` | HASH (temporary id → real id) | 1 day | What each temporary recurring id became when the flush INSERTed it. Before flushing a recurring table or a list that refers to one, the flush re-keys any temporary id a late writer put back |
| `force_refresh:{user_id}` | STRING ("1") | 60s | Signal for frontend to auto-refresh dashboard after a provider sync. NOTE: written by the sync engine, but no consumer was found in app.py, middleware.py, redis_manager.py or the templates — verify before relying on it |
| `provider_sync_lock:{user_id}` | STRING ("1") | 300s (5 min) | Per-user mutex preventing concurrent provider sync processing (SETNX). Reserved: no producer until a bank provider is configured |
| `linked_connections_to_delete:{user_id}` | SET | — | Connection IDs recently deleted by user; webhook handlers skip events for these |
| `recurring_retired:{user_id}` | STRING (YYYY-MM-DD) | 2 days | The user's local date `_retire_ended_recurring` last ran for. Set on the first page they open each day; while it matches today, ended recurrings are not looked for again |

---

## Dirty Tables Reference

The `dirty_tables:{user_id}` SET can contain any of these table names, indicating that the corresponding `{table}:v1:{user_id}` key has pending changes:

```
income_categories, income_category_groups, expense_categories, expense_category_groups,
income_entries, expense_entries, recurring_income, recurring_expense, recurring_c_expense,
recurring_income_buckets, recurring_expense_buckets, recurring_c_expense_buckets,
starting_balance, totals_remainders, totals_remainders_d, totals_remainders_m,
savings_entries, savings_adjustments, credit_accounts, c_expense_categories,
c_expense_entries, c_payment_entries, c_a_balances, c_a_balances_d, c_a_balances_m,
buds, bud_items, linked_provider_profiles, linked_connections, linked_accounts,
linked_transactions, category_memory, notifications, password_resets,
setup_state, users, recurring_mismatches, recurring_suggestions
```

## Pending Deletes Reference

The `pending_deletes:{table}:{user_id}` SET can exist for these tables:

```
income_entries, expense_entries, c_expense_entries, c_payment_entries,
recurring_income, recurring_expense, recurring_c_expense,
recurring_income_buckets, recurring_expense_buckets, recurring_c_expense_buckets,
income_categories, expense_categories, c_expense_categories,
credit_accounts, buds, bud_items, notifications, recurring_mismatches, recurring_suggestions
```
