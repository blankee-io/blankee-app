#!/usr/bin/env python3
"""
Bring a database up to date. Used by both install paths and safe to re-run.

WHY THIS EXISTS RATHER THAN "just load schema.sql": install/sql/schema.sql is a
dump from a point in the past. It is missing nine later migrations - is_savings,
the recurring_* tables, the category_type unification, the decimal widening,
instance_settings, the SMTP verification columns, users.is_admin, and the
totals_remainders_m foreign key. Loading it alone produces a database the
application cannot actually run on: provision_user() writes is_savings on its
first call.

WHY IT SHELLS OUT TO THE mysql CLIENT: schema.sql is a mysqldump containing
DELIMITER, which is a client directive rather than server SQL. Splitting
statements in Python and feeding them to a driver breaks on it. The client
already knows how.

IDEMPOTENCE: applied files are recorded in a schema_migrations table, so a
second run does nothing. On a database that predates that table - an existing
deployment - every file is attempted once with --force, which continues past
"already exists" errors, and the verification at the end is what actually
decides whether the schema is correct. That check is the point: it asserts the
end state rather than trusting that the steps ran.

    python3 install/migrate.py                 # uses DB_* from the environment
    python3 install/migrate.py --verify-only   # check, change nothing
"""

import argparse
import os
import re
import subprocess
import sys

# The file list lives in migration_manifest.py so that version_info.py can read
# it without importing this module, which would pull subprocess into the web
# application. This import works because running `python3 install/migrate.py`
# puts install/ at the front of sys.path.
from migration_manifest import BASELINE, MIGRATIONS, MIGRATIONS_DIR, REPO_ROOT

# What must be true when this finishes. Checked against the live schema, so a
# migration that silently did nothing is caught here rather than by a 500 later.
EXPECTED_TABLES = (
    'simplefin_credentials',
    'user_ai_settings',
    'bank_pulls',
    'users', 'income_categories', 'expense_categories', 'income_entries',
    'expense_entries', 'credit_accounts', 'totals_remainders',
    'totals_remainders_d', 'totals_remainders_m', 'savings_entries',
    'notifications', 'setup_state', 'password_resets', 'instance_settings',
    'recurring_mismatches', 'recurring_suggestions', 'linked_accounts',
    'bucket_prompts',
    'autobalance_settings',
    'bill_reminders',
    'payment_plans',
    'widget_tokens',
    'instance_apps',
    'bundles', 'bundle_items',
    'loaf_shelves', 'loaf_baskets', 'loaf_entries',
)
EXPECTED_COLUMNS = (
    ('users', 'is_admin'),
    ('users', 'ai_categorization'),
    ('simplefin_credentials', 'access_url_encrypted'),
    ('user_ai_settings', 'verified_fingerprint'),
    ('linked_transactions', 'matched_pending_id'),
    ('device_tokens', 'relay_secret'),
    ('device_tokens', 'apns_environment'),
    ('linked_transactions', 'depleted_bucket'),
    ('linked_transactions', 'split_parts'),
    ('category_memory', 'split_lines'),
    ('recurring_expense', 'paybacks'),
    ('income_entries', 'payback_of'),
    ('income_entries', 'payback_entry'),
    ('bank_pulls', 'pull_date'),
    ('users', 'member_since'),
    ('users', 'setup_step'),
    ('income_categories', 'is_savings'),
    ('expense_categories', 'is_savings'),
    ('instance_apps', 'enabled'),
    ('instance_settings', 'smtp_password_encrypted'),
    ('instance_settings', 'verified_at'),
    ('instance_settings', 'verification_secret'),
    ('instance_settings', 'verified_fingerprint'),
    ('instance_settings', 'verification_sent_at'),
    ('instance_settings', 'verification_attempts'),
    ('users', 'timezone'),
    ('users', 'email_notify_disabled'),
    ('notifications', 'type'),
    ('c_expense_categories', 'bundle_id'),
    ('bundle_items', 'credit_account_id'),
    ('bundle_items', 'bundle_id'),
    ('expense_categories', 'is_bundle'),
    ('c_expense_categories', 'is_bundle'),
    ('expense_entries', 'bundle_item_id'),
    ('c_expense_entries', 'bundle_item_id'),
    ('autobalance_settings', 'income_category_id'),
    ('autobalance_settings', 'expense_category_id'),
    ('bill_reminders', 'notify_time'),
    ('bill_reminders', 'last_sent'),
    ('payment_plans', 'notified'),
    ('loaf_baskets', 'balance_checked_on'),
    ('payment_plans', 'last_date'),
    ('recurring_income', 'pay_type'),
    ('recurring_income', 'shelf_id'),
    ('recurring_income', 'pay_rate'),
    ('recurring_income', 'take_home_pct'),
    ('recurring_income', 'overtime'),
    ('recurring_income', 'paid_holidays'),
    ('recurring_income', 'salary_period'),
    ('recurring_income', 'take_home_dismissed'),
    ('loaf_shelves', 'pay_lag_days'),
    ('loaf_shelves', 'payday_shift'),
    ('users', 'summary_layout'),
    ('credit_accounts', 'statement_day'),
    ('credit_accounts', 'payment_due_day'),
    # The interesting parts of the Loaf schema rather than proof the table
    # exists: the ceiling that stops accrual, one end of the work week, the
    # days inside that week nobody actually attends, and the figure an
    # override is measured against.
    ('loaf_baskets', 'max_balance_hours'),
    ('loaf_baskets', 'mon_start'),
    ('loaf_baskets', 'accrual_only_weekdays'),
    ('loaf_baskets', 'accrual_basis'),
    ('loaf_baskets', 'period_hours'),
    ('loaf_baskets', 'holidays'),
    ('loaf_baskets', 'custom_holidays'),
    # The job a pool of hours belongs to. Nullable this release - see the
    # header of add_loaf_shelves.sql on why NOT NULL would turn the
    # update window, where new schema serves old code, into an outage.
    ('loaf_baskets', 'shelf_id'),
    ('loaf_shelves', 'source_basket_id'),
    ('loaf_shelves', 'period_hours'),
    ('loaf_shelves', 'holidays'),
    ('loaf_shelves', 'mon_start'),
    ('loaf_shelves', 'accrual_only_weekdays'),
    ('loaf_shelves', 'uncharged_weekdays'),
    ('loaf_entries', 'computed_hours'),
    ('loaf_entries', 'direction'),
    ('recurring_mismatches', 'entry_id'),
    ('recurring_mismatches', 'detected_amount'),
    ('recurring_mismatches', 'detected_shift'),
    ('recurring_mismatches', 'expected_date'),
    ('recurring_mismatches', 'observed_date'),
)
EXPECTED_CONSTRAINTS = (
    ('totals_remainders_m', 'totals_remainders_m_ibfk_1'),
    ('c_expense_categories', 'c_expense_categories_bundle_fk'),
    ('bundle_items', 'bundle_items_account_fk'),
    ('bundle_items', 'bundle_items_ibfk_1'),
    ('bundles', 'bundles_ibfk_1'),
    ('bundles', 'bundles_ibfk_2'),
    ('expense_entries', 'expense_entries_ibfk_bundle_item'),
    ('c_expense_entries', 'c_expense_entries_ibfk_bundle_item'),
    ('autobalance_settings', 'autobalance_settings_income_fk'),
    ('autobalance_settings', 'autobalance_settings_expense_fk'),
    ('bill_reminders', 'bill_reminders_ibfk_1'),
    ('payment_plans', 'payment_plans_ibfk_1'),
    ('loaf_baskets', 'loaf_baskets_ibfk_1'),
    ('loaf_entries', 'loaf_entries_ibfk_1'),
    ('loaf_entries', 'loaf_entries_basket_fk'),
)


def db_config():
    """DB settings from the environment, the same names the app itself reads."""
    missing = [k for k in ('DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME')
               if not os.environ.get(k)]
    if missing:
        sys.exit(f'Missing environment variables: {", ".join(missing)}')
    return {
        'host': os.environ['DB_HOST'],
        'user': os.environ['DB_USER'],
        'password': os.environ['DB_PASSWORD'],
        'name': os.environ['DB_NAME'],
    }


_SSL_ARGS = None


def ssl_args(cfg):
    """
    Extra client arguments needed to reach this server, or none. Decided once.

    Debian's `default-mysql-client` is MariaDB's, and since 11.x it verifies the
    server's certificate by default. The `mysql:8.0` image generates a
    self-signed one, so `mysql` refuses a connection that pymysql - and
    therefore the application itself - makes happily. The symptom is an install
    that never finishes rather than an error anybody would connect to TLS.

    Strict first. The flag is added only when a plain connection fails on the
    certificate AND the client understands how to relax it: Oracle's client does
    not verify and does not know `--ssl-verify-server-cert`, so passing it
    always would break every Debian-package install to fix the container one.
    `BLANKEE_MYSQL_SSL_ARGS` lets the Docker entrypoint, which has already
    worked this out while waiting for the server, hand the answer over.
    """
    global _SSL_ARGS
    if _SSL_ARGS is not None:
        return _SSL_ARGS

    from_env = os.environ.get('BLANKEE_MYSQL_SSL_ARGS', '').split()
    if from_env:
        _SSL_ARGS = from_env
        return _SSL_ARGS

    def probe(extra):
        cmd = ['mysql', '--no-defaults'] + extra + [
            '-h', cfg['host'], '-u', cfg['user'], '--batch', '--skip-column-names',
            cfg['name'], '-e', 'SELECT 1']
        env = dict(os.environ, MYSQL_PWD=cfg['password'])
        return subprocess.run(cmd, capture_output=True, text=True, env=env)

    plain = probe([])
    if plain.returncode == 0 or not re.search(
            r'certificate|TLS/SSL error', plain.stderr or '', re.I):
        _SSL_ARGS = []
        return _SSL_ARGS

    relaxed = ['--ssl-verify-server-cert=0']
    _SSL_ARGS = relaxed if probe(relaxed).returncode == 0 else []
    if _SSL_ARGS:
        print("  the client refuses the server's self-signed certificate; "
              "connecting without verifying it")
    return _SSL_ARGS


def mysql(cfg, sql=None, stdin_text=None, force=False):
    """
    Run SQL through the mysql client. Returns (returncode, stdout, stderr).

    The password goes in via MYSQL_PWD rather than -p on the command line, where
    it would be visible to anyone running ps.
    """
    # --no-defaults must come first, and matters more than it looks: a password
    # in /root/.my.cnf takes precedence over MYSQL_PWD, so on a machine that has
    # one this connects as the wrong identity and fails with "Access denied" for
    # credentials that are perfectly correct. An installer cannot depend on
    # whatever option files the operator happens to have.
    cmd = (['mysql', '--no-defaults'] + ssl_args(cfg)
           + ['-h', cfg['host'], '-u', cfg['user'], '--batch', '--skip-column-names'])
    if force:
        cmd.append('--force')
    cmd.append(cfg['name'])
    if sql:
        cmd.extend(['-e', sql])

    env = dict(os.environ, MYSQL_PWD=cfg['password'])
    proc = subprocess.run(cmd, input=stdin_text, env=env,
                          capture_output=True, text=True)
    return proc.returncode, proc.stdout.strip(), proc.stderr.strip()


def query(cfg, sql):
    """One-column query as a list of strings."""
    rc, out, err = mysql(cfg, sql=sql)
    if rc != 0:
        sys.exit(f'Query failed: {err}')
    return [line for line in out.splitlines() if line]


def read_migration(name):
    """
    A migration file's SQL, with table encryption stripped unless asked for.

    schema.sql declares ENCRYPTION='Y' on 37 tables. That needs a keyring
    component, which a default MySQL 8 does not have - so a fresh install fails
    at the first CREATE TABLE with "Can't find master key from keyring". Set
    MYSQL_TABLE_ENCRYPTION=1 if the server is configured for it.
    """
    path = os.path.join(MIGRATIONS_DIR, name)
    with open(path, 'r', encoding='utf-8') as f:
        sql = f.read()
    if os.environ.get('MYSQL_TABLE_ENCRYPTION') != '1':
        sql = re.sub(r"\s*ENCRYPTION='Y'", '', sql)
    return sql


def ensure_tracking_table(cfg):
    rc, _, err = mysql(cfg, sql="""
        CREATE TABLE IF NOT EXISTS schema_migrations (
            filename varchar(255) NOT NULL,
            applied_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (filename)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    """)
    if rc != 0:
        sys.exit(f'Could not create schema_migrations: {err}')


def applied(cfg):
    return set(query(cfg, "SELECT filename FROM schema_migrations"))


def record(cfg, name):
    mysql(cfg, sql="INSERT IGNORE INTO schema_migrations (filename) VALUES "
                   f"('{name}')")


def apply_file(cfg, name):
    """
    Apply one file with --force, so statements that are already in place do not
    abort the rest. Whether it worked is settled by verify(), not by this.
    """
    sql = read_migration(name)
    rc, _, err = mysql(cfg, stdin_text=sql, force=True)
    noise = [line for line in err.splitlines()
             if line and 'Using a password' not in line]
    return rc, noise


def table_exists(cfg, table):
    rows = query(cfg, "SELECT COUNT(*) FROM information_schema.TABLES "
                      f"WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '{table}'")
    return bool(rows) and rows[0] != '0'


def verify(cfg):
    """Assert the end state. Returns a list of problems."""
    problems = []

    for table in EXPECTED_TABLES:
        if not table_exists(cfg, table):
            problems.append(f'missing table: {table}')

    for table, column in EXPECTED_COLUMNS:
        rows = query(cfg, "SELECT COUNT(*) FROM information_schema.COLUMNS "
                          f"WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '{table}' "
                          f"AND COLUMN_NAME = '{column}'")
        if not rows or rows[0] == '0':
            problems.append(f'missing column: {table}.{column}')

    for table, constraint in EXPECTED_CONSTRAINTS:
        rows = query(cfg, "SELECT COUNT(*) FROM information_schema.REFERENTIAL_CONSTRAINTS "
                          f"WHERE CONSTRAINT_SCHEMA = DATABASE() "
                          f"AND CONSTRAINT_NAME = '{constraint}'")
        if not rows or rows[0] == '0':
            problems.append(f'missing constraint: {table}.{constraint}')

    # A unique index is not a referential constraint, so EXPECTED_CONSTRAINTS
    # cannot see it - and apply_file runs with --force, so a CREATE UNIQUE INDEX
    # that failed on colliding rows would neither abort the migration nor show
    # up anywhere. This is the check that catches it. It is also the whole point
    # of rename_buds_to_bundles.sql: without it two bundles of the same name
    # share one category on a card.
    rows = query(cfg, "SELECT COUNT(*) FROM information_schema.STATISTICS "
                      "WHERE TABLE_SCHEMA = DATABASE() "
                      "AND TABLE_NAME = 'c_expense_categories' "
                      "AND INDEX_NAME = 'idx_c_expense_categories_account_bundle' "
                      "AND NON_UNIQUE = 0")
    if not rows or rows[0] == '0':
        problems.append('missing unique index: '
                        'c_expense_categories.idx_c_expense_categories_account_bundle')

    # interest_rate is a widening, not a new column, so its presence cannot be
    # inferred from a name either. The projection multiplies by this, and the
    # form has always offered three decimals, so losing the third is a wrong
    # number rather than a cosmetic one.
    rows = query(cfg, "SELECT COLUMN_TYPE FROM information_schema.COLUMNS "
                      "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'credit_accounts' "
                      "AND COLUMN_NAME = 'interest_rate'")
    if rows and 'decimal(6,3)' not in rows[0]:
        problems.append(f'credit_accounts.interest_rate is {rows[0]}, expected decimal(6,3)')

    # The decimal widening is a column type change, so its presence cannot be
    # inferred from a name.
    rows = query(cfg, "SELECT COLUMN_TYPE FROM information_schema.COLUMNS "
                      "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'income_entries' "
                      "AND COLUMN_NAME = 'amount'")
    if rows and 'decimal(15,2)' not in rows[0]:
        problems.append(f'income_entries.amount is {rows[0]}, expected decimal(15,2)')

    # Every user-scoped table should cascade, or deleting an account leaves
    # orphans - the bug that cost 5,580 rows before it was found.
    rows = query(cfg, """
        SELECT c.TABLE_NAME FROM information_schema.COLUMNS c
        WHERE c.TABLE_SCHEMA = DATABASE() AND c.COLUMN_NAME = 'user_id'
          AND c.TABLE_NAME NOT LIKE 'quiltt_purge_backup%'
          AND c.TABLE_NAME NOT IN (
              SELECT k.TABLE_NAME FROM information_schema.KEY_COLUMN_USAGE k
              JOIN information_schema.REFERENTIAL_CONSTRAINTS r
                ON r.CONSTRAINT_NAME = k.CONSTRAINT_NAME
               AND r.CONSTRAINT_SCHEMA = k.TABLE_SCHEMA
              WHERE k.TABLE_SCHEMA = DATABASE() AND k.REFERENCED_TABLE_NAME = 'users'
                AND k.COLUMN_NAME = 'user_id' AND r.DELETE_RULE = 'CASCADE')
    """)
    for table in rows:
        problems.append(f'{table} has user_id but no cascading foreign key to users')

    return problems


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--verify-only', action='store_true',
                        help='check the schema and change nothing')
    args = parser.parse_args()

    cfg = db_config()
    print(f"database: {cfg['name']} on {cfg['host']} as {cfg['user']}")

    rc, _, err = mysql(cfg, sql='SELECT 1')
    if rc != 0:
        sys.exit(f'Cannot connect: {err}')

    if not args.verify_only:
        ensure_tracking_table(cfg)
        done = applied(cfg)

        if not table_exists(cfg, 'users'):
            print(f'  applying baseline {BASELINE}')
            rc, noise = apply_file(cfg, BASELINE)
            if noise:
                for line in noise[:5]:
                    print(f'      {line}')
            record(cfg, BASELINE)
        elif BASELINE not in done:
            print(f'  baseline {BASELINE}: schema already present, recording as applied')
            record(cfg, BASELINE)

        for name in MIGRATIONS:
            if name in done:
                print(f'  {name}: already applied')
                continue
            path = os.path.join(MIGRATIONS_DIR, name)
            if not os.path.exists(path):
                print(f'  {name}: MISSING FROM THE REPO - skipped')
                continue
            rc, noise = apply_file(cfg, name)
            already = [n for n in noise if 'Duplicate' in n or 'already exists' in n]
            if already:
                print(f'  {name}: partly in place already ({len(already)} statement(s) skipped)')
            else:
                print(f'  {name}: applied')
            record(cfg, name)

    print()
    print('verifying the schema...')
    problems = verify(cfg)
    if problems:
        print(f'  {len(problems)} problem(s):')
        for p in problems:
            print(f'    - {p}')
        sys.exit(1)

    print(f'  ok: {len(EXPECTED_TABLES)} tables, {len(EXPECTED_COLUMNS)} columns, '
          f'{len(EXPECTED_CONSTRAINTS)} constraint(s), all user tables cascade')
    return 0


if __name__ == '__main__':
    sys.exit(main())
