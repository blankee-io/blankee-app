# Blankee

Budget tracking and forecasting. Flask + MySQL + Redis, self-hosted.

Licensed under the [GNU Affero General Public License v3.0](LICENSE). Bundled
third-party components are listed in
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) for a dev
setup and the conventions that matter, and
[Discussions](https://github.com/blankee-io/blankee-app/discussions) for anything
that is not yet a bug. Found a security problem? [SECURITY.md](SECURITY.md).

---

## Install

Two options. Both install everything — database, cache, web server, Python
dependencies, schema and generated secrets — and both end at the same place: a
running site whose first account becomes the administrator.

Either way, start from an up-to-date machine with `git` available. A minimal
container image typically has neither:

```bash
sudo apt update && sudo apt-get upgrade -y
sudo apt-get install -y git
```

### Docker

Needs Docker with the Compose plugin. Nothing else.

```bash
git clone https://github.com/blankee-io/blankee-app.git && cd blankee-app
# main is where development lands; a release is a tag. Take the newest one:
git checkout "$(git tag -l 'v[0-9]*' --sort=-v:refname | head -n1)"
cp .env.docker.example .env
```

Fill in the three secrets `.env` asks for — the file lists the command to
generate each — then:

```bash
docker compose up -d
```

Open <http://localhost:18420>. Change `HTTP_PORT` in `.env` if you want a
different one.

### Debian / Ubuntu

Installs onto the machine directly with Apache and mod_wsgi. Run the update and
`git` step above first.

```bash
sudo apt update && sudo apt-get upgrade -y
sudo apt-get install -y git

sudo git clone https://github.com/blankee-io/blankee-app.git /opt/blankee
cd /opt/blankee
# main is where development lands; a release is a tag. Take the newest one:
sudo git checkout "$(git tag -l 'v[0-9]*' --sort=-v:refname | head -n1)"
sudo ./install/install.sh --server-name budget.example.com
```

The installer takes it from there — Apache, mod_wsgi, MySQL, Redis and Python
are all installed by it, so `git` is the only thing needed up front.

Clone it somewhere Apache can reach. **Not your home directory** — `/root` is
mode `700`, so www-data cannot traverse into it, and the result is `Internal
Server Error` on every request with the real cause buried in the Apache log. The
installer now refuses to continue in that situation, but `/opt/blankee` or
`/var/www/blankee` avoids it entirely.

To see what it would touch without changing anything:

```bash
sudo ./install/install.sh --check
```

This serves on **port 18420**, matching the Docker default, and Apache is
configured to bind nothing else — not 80, not 443. Open
`http://budget.example.com:18420/`, or `http://<server-ip>:18420/` if DNS is not
pointing at it yet; the installer disables Apache's default site, so the app
answers for any hostname. Pick a different port with:

```bash
sudo ./install/install.sh --server-name budget.example.com --port 39000
```

Because the standard ports are deliberately left free, the installer replaces
`/etc/apache2/ports.conf` — Debian ships it with `Listen 80` and a `Listen 443`
inside an `ssl_module` guard, which would otherwise stay open regardless of how
the vhost is written. The original is kept once as
`ports.conf.blankee-orig`. If you are adding Blankee to a machine already
serving other sites from Apache, that is the one file to look at first.

If the browser cannot reach it, the app is usually fine and something in front
of it is not. Check, in order:

```bash
systemctl is-active apache2
ss -lntp | grep ':18420'                        # is anything listening?
curl -I http://127.0.0.1:18420/register         # does it answer locally?
sudo ufw status                                 # a firewall the installer does not touch
tail -30 /var/log/apache2/blankee_error.log
```

A local `200` or `302` with nothing reachable from outside means the port is
blocked or unmapped rather than misconfigured — on a Docker container it needs
`-p 18420:18420`, and on LXC or a VM check the host firewall.

Re-running an existing install is worth doing once for a security fix: the
config directory used to be group-writable by the web user, and write permission
on a *directory* is the right to rename or unlink what is in it — so the web user
could have swapped out the virtualenv that root runs `pip` from, or replaced
`blankee.wsgi`, the file that loads the application. Both are root-owned, which
was not enough. The directory is now `750`, which closes it. Nothing moves and
nothing else changes.

It generates its own secrets and database password into
`/var/www/budget_env/.env`. Re-running is safe — existing secrets are kept,
because regenerating them would log everyone out and orphan the stored SMTP
password.

Serving is plain HTTP. For HTTPS, see **Putting it on the internet** below —
in short, certificates cannot be issued for a service on port 18420, so this
needs either port 80/443 or a reverse proxy in front.

### Putting it on the internet

Reaching Blankee from outside your network takes three things, and the middle
one is where people get stuck.

**1. DNS.** An `A` record for the name at your public address, and a port forward
to the machine.

**2. A certificate — and this is the constraint.** Let's Encrypt proves you
control a name in one of three ways: HTTP-01 on **port 80**, TLS-ALPN-01 on
**port 443**, or DNS-01 with a TXT record. There is no challenge that validates a
service listening on port 18420. So certbot cannot issue a certificate for
Blankee on its own port, however it is invoked.

That leaves three real options:

- **Put a reverse proxy on 443 in front** — the usual answer. The proxy holds the
  certificate and renews it, and visitors get a normal `https://name/` with no
  port to remember. Blankee stays on 18420, reachable only from the proxy.
- **Run Blankee itself on 443**, with `--port 443`, and let certbot manage that
  vhost. Simplest if the machine serves nothing else.
- **Use DNS-01**, which needs no open port at all, if your DNS provider has a
  certbot plugin. Useful when 80 and 443 cannot be opened.

An nginx proxy in front looks like this:

```nginx
server {
    listen 443 ssl;
    server_name app.example.com;

    ssl_certificate     /etc/letsencrypt/live/app.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/app.example.com/privkey.pem;

    location / {
        proxy_pass http://10.0.0.5:18420;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        # Uploads are capped by the application; this only stops nginx from
        # rejecting a profile picture before it ever arrives.
        client_max_body_size 10m;
    }
}
```

**3. Tell Blankee.** Two settings in `/var/www/budget_env/.env`, or the
environment under Docker:

```bash
APP_URL=https://app.example.com     # no port, since the proxy is on 443
TRUST_PROXY=1                       # number of proxies in front
```

`APP_URL` is what builds links in password-reset and notification emails, and it
is also what switches the session cookie to `Secure` — so setting it to the
`https://` address is what stops that cookie travelling over plain HTTP.

`TRUST_PROXY` is off by default and should stay off unless there really is a
proxy. `X-Forwarded-For` and `X-Forwarded-Proto` are ordinary request headers, so
an instance that believes them while directly reachable lets any client claim any
address and any scheme. Set it to the number of proxies, so only that many hops
are trusted.

Two things worth checking once it is up:

- **Do not also expose 18420 to the internet.** If both paths work, the proxied
  one is `https` and the direct one is not, and `Secure` cookies mean signing in
  over the direct path silently fails to stick.
- If you must keep a plain-HTTP path working — a LAN address alongside the public
  name — set `SESSION_COOKIE_SECURE=0`. That is a deliberate weakening, and the
  reason it exists is that the alternative is a login page that appears to work
  and then loops.

### If the address changes

Moving the server to a new IP or hostname does not break the site — the vhost
answers on its port whatever name is used to reach it. What it does break is
**links in email**: password resets and notification emails are built from
`APP_URL`, so a stale value sends people to an address that no longer answers,
while everything you can see keeps working.

If you installed against a *hostname* and only the IP behind it moved, there is
nothing to do. Otherwise, point `APP_URL` at the new address:

```bash
sudo sed -i 's|^APP_URL=.*|APP_URL=http://192.168.1.50:18420|' /var/www/budget_env/.env
sudo systemctl reload apache2
```

Or re-run the installer, which sets `APP_URL` and the vhost's `ServerName`
together and is safe to repeat — existing secrets and data are kept:

```bash
sudo /opt/blankee/install/install.sh --server-name 192.168.1.50
```

`ServerName` on its own is cosmetic here, because the installer disables every
other site and this vhost answers for any hostname on its port. `APP_URL` is the
one that matters. Under Docker it is set in `.env` beside the other settings, so
change it there and `docker compose up -d`.

### First run

Open the site and create an account. It becomes the administrator, and
registration closes permanently behind it — after that, accounts are created
from the admin console. That console is also where email delivery is set up,
which is what enables notifications and the Forgot Password link.

### Push notifications for the iOS app

The iOS app registers each phone with the server, and from then on every
notification that is emailed is also pushed to it. Nothing to set up: Apple
only accepts a push from the key of the account that signed the app, which is
blankee.io's, so the server asks the relay at `PUSH_RELAY_URL` (set by the
installer) to send the nudge. The relay is told the notification's id and
nothing else - no text, no amounts, not even the server's address - and the
phone fetches the notification from your server itself before showing it.
`relay/README.md` in the source describes it, and it is the one piece of Blankee
that is not self-hosted. Set `PUSH_RELAY_URL` empty to send no pushes at all.

**If you sign your own build of the app**, you have your own APNs key and can
push directly, bypassing the relay:

1. At developer.apple.com, under **Certificates, Identifiers & Profiles > Keys**,
   create a key with **Apple Push Notifications service (APNs)** enabled and
   download the `.p8` file. It can be downloaded once; keep it somewhere safe.
   Note the **Key ID** shown beside it and the **Team ID** at the top right of
   the account.
2. Put the file where the web server can read it:

   ```bash
   sudo install -o www-data -g www-data -m 400 AuthKey_XXXXXXXXXX.p8 /etc/blankee/apns.p8
   ```

3. Fill in the four `APNS_` lines in `/var/www/budget_env/.env` (they are there,
   commented out) and reload:

   ```bash
   sudo systemctl reload apache2
   ```

`APNS_USE_SANDBOX` has to match how the app was installed on the phone: `true`
for a build from Xcode or TestFlight, `false` for the App Store. Apple issues a
different device token for each, and a token sent to the wrong environment is
refused as `BadDeviceToken` - which the server takes as a dead device and
forgets. The log (`/var/log/blankee/blankee_error.log`, tag `PUSH`) says which.
Under Docker the same four settings go in `.env` and the key is mounted into
the container.

### Upgrading

The admin console has an **Updates** section: it shows the running version and a
button that checks for a newer one. If there is an update it offers to install
it — pulling the code, installing any new dependencies, applying migrations and
reloading the application.

The web server cannot do any of that itself, and deliberately so: it can only
write a request flag, which a root-owned systemd timer picks up within a minute.
Progress and the result go to two places: `journalctl -u blankee-update`, and
`/var/log/apache2/blankee_error.log` alongside the application's own entries, so
an update is visible in the log you already read. A failure leaves the exact
recovery commands in the console.

There is also an **Update automatically** toggle, off by default. With it on, a
nightly timer checks at midnight and installs anything newer. Worth a moment's
thought before turning on: it means code from the internet is installed and run
while nobody is watching, and a release with a problem reaches you before anyone
has noticed. The trade is that fixes arrive without you having to remember.

To turn the button off entirely, set `SELF_UPDATE=0` in
`/var/www/budget_env/blankee.conf`; the console then shows the commands instead.
`AUTO_UPDATE=0` in the same file turns off just the nightly run. Both are off
automatically under Docker, where the code is part of the image.

#### From a shell

```bash
# Debian/Ubuntu — the same steps the console runs
sudo systemctl start blankee-update            # applies an update if there is one
sudo /opt/blankee/install/blankee_update.py --dry-run --force   # check without changing anything

# Docker
git pull && docker compose up -d --build
```

Or by hand, which is what to reach for if the updater itself is the problem:

```bash
cd /opt/blankee
sudo git pull
sudo /var/www/budget_env/venv/bin/pip install -r requirements.txt
set -a; . /etc/blankee/db.conf; set +a
sudo -E /var/www/budget_env/venv/bin/python install/migrate.py
sudo /opt/blankee/install/install.sh --permissions-only
sudo systemctl restart apache2
```

Two of those steps are easy to skip and both bite later. **`pip install` is not
optional** — a release that adds a dependency fails at import without it. And
`migrate.py` reads its database credentials from the environment, so it needs
`db.conf` sourced; `sudo` alone scrubs the environment and it exits with
"Missing environment variables".

To check the schema without changing it, add `--verify-only`.

---

---

## Developing

Docker builds the working tree, so a clone is all you need. The override file is
what makes it iterable — with it, an edit to a template or anything under
`static/` shows up on the next request, and a `.py` change needs only
`docker compose restart app`. Without it the whole tree is baked into the image
and every change means a rebuild.

```bash
git clone https://github.com/blankee-io/blankee-app.git && cd blankee-app
cp .env.docker.example .env                                 # the three secrets it names
cp docker-compose.override.yml.example docker-compose.override.yml
docker compose up -d --build
```

Then <http://localhost:18420>, and the first account you create becomes the
administrator. The override also exposes MySQL on `127.0.0.1:13306` and Redis on
`127.0.0.1:16379`, which is most of how you debug Redis-first code, and sets
`BANK_PROVIDER=null` so nothing reaches a real bank while you work.

After changing `requirements.txt`:

```bash
docker compose up -d --build app
```

There is no test suite. What there is, and what runs on every pull request:

```bash
python3 install/check_requirements.py          # every import declared
python3 install/build_fa_fallback.py --check    # no Pro-only icon without a fallback
python3 install/check_migrations.py             # a migration registered in all three places
```

[CONTRIBUTING.md](CONTRIBUTING.md) has the conventions — Redis-first writes, the
colour palette, the shared toast and modal, structured logging, and what a
migration has to touch.

## Logs

Sign in as the administrator and open **Logs** from the profile menu, or go to
`/admin/logs`. It reads the instance's own log files — filter by level, tag,
user, endpoint or request id, search the message text, and export what matches
as CSV. Updates appear there too, tagged `UPDATE`.

Everything lives in **`/var/log/blankee`**, which Blankee owns rather than
sharing with Apache:

```
/var/log/blankee/
    blankee_error.log            # live; the application and the updater
    blankee_access.log           # live
    blankee_app_YYYYMMDD.log     # one per day, kept 180 days
```

The directory is `root:www-data 750`, which is what lets the viewer read it as
the web user. The alternative — adding `www-data` to the `adm` group — would
also hand it `syslog`, `auth.log` and `mail.log`, and a flaw in the web
application has no business reaching those.

Rotation is `/etc/cron.d/blankee-logs`, installed for you, running at 23:59.
It is the *only* thing rotating these files: because they are no longer under
`/var/log/apache2`, Debian's apache2 logrotate rule does not glob them, and
nothing ships a second rule. It copies and truncates rather than renaming, so
Apache keeps writing to the same open file. `BLANKEE_LOG_DIR` overrides the
location, `BLANKEE_ROTATED_LOG_DIR` the archive destination.

**Upgrading from before 1.4.0:** the log path is set in the Apache vhost, and
the updater cannot reload a vhost — it reloads the WSGI application. Run the
installer once to move them:

```bash
sudo /opt/blankee/install/install.sh --server-name budget.example.com
```

Until you do, the viewer says so plainly rather than showing an empty table.
Under Docker there are no log files at all — gunicorn writes to standard output,
so use `docker compose logs -f app`, which the page also tells you.

---

## Icons

Blankee ships with **Font Awesome Free**, so it works out of the box.

If you own a **Font Awesome Pro** licence, drop your build in and the app uses it
automatically — no setting to flip, and no restart. It looks for
`static/fontawesome/css/all.min.css` on each page load:

```
static/fontawesome/
    css/all.min.css
    css/custom-icons.min.css     # only if you use a Font Awesome Kit
    webfonts/
```

Remove the directory and it falls straight back to Free. That directory is
gitignored, because Pro is commercial per-seat software and cannot be
redistributed.

Roughly 35 icons exist only in Pro, so the Free path maps each to a Free
equivalent via `static/css/fa-pro-fallback.css`. **That file is generated — do
not edit it.** To change which Free icon stands in for a Pro one, edit the map
and regenerate:

```bash
$EDITOR install/fa_fallback_map.json
python3 install/build_fa_fallback.py
```

### Adding a Pro icon later

Nothing stops you using a new Pro icon — but if it has no fallback, anyone
without a Pro licence sees a blank box. This catches that:

```bash
python3 install/build_fa_fallback.py --check
```

It exits non-zero and names any Pro icon used without a mapping, along with the
files using it. Worth running before you commit.

It also checks *style* availability, which is a separate trap: Free has 2,583
icons but only 273 in regular, so `fa-regular fa-lock` renders an empty box even
though `fa-lock` is plainly in Free. The regular family is listed in
`install/fa_free_regular.txt`, and any icon requested in regular that Free only
has in solid gets an automatic override to solid rather than being left blank.

Two things it cannot see. Class names assembled at runtime — such as
`'fa-chevron-' + direction` — are invisible to a static scan; there is an
`ignore` list in the map for those. And a mapping is only as good as the icon it
points at: `--check` verifies the target exists in Free, but not that it means
the right thing.

---

## Connecting a bank (SimpleFIN)

Blankee reads bank accounts through [SimpleFIN Bridge](https://beta-bridge.simplefin.org/),
a service each person signs up for themselves - $1.50 a month or $15 a year,
paid to SimpleFIN, not to Blankee. There is no widget: the Bridge hands the
person a one-time **Setup Token**, and they paste it into Blankee. The setup
wizard (step 3) and the **Bank Connection** section of the Settings page walk
through it:

1. **Create your SimpleFIN account** - sign up with an email, subscribe, then
   add each bank under *Financial Institutions → New Connection*.
2. **Make a Setup Token** - *Apps → New Connection*, name it "Blankee",
   *Create Setup Token*, copy it. A token works once.
3. **Paste it into Blankee** - the accounts appear; say what each one is
   (Checking, Savings, Credit card, or Don't import). One checking and one
   savings account can be imported, and any number of cards.

Blankee keeps the resulting access URL encrypted with `SETTINGS_ENCRYPTION_KEY`
and pulls from SimpleFIN at most about 20 times a day (the Bridge allows 24).

**What happens after linking.** Every morning at six, in the person's own
timezone, Blankee pulls what posted to the linked checking account and cards
since the last pull (savings accounts are not imported - a transfer into
savings is the checking side's expense, and the savings balance is read from
the feed). Each posted transaction becomes an entry at once, in a guessed
category - the merchant memory first, Claude if it is on, else a forecast
nearby of the same amount, else Uncategorized - and waits in the "Did these
come through?" modal to be confirmed or moved. Forecasts on a linked account
are no longer asked about in the evening: a transaction that matches one
fulfils it, and one dated today or earlier that nothing matches is moved to
tomorrow. After each pull the
checking, savings and card balances are matched to the bank's as of
yesterday. **Sync now** in the Bank
Connection section runs the same pull by hand (it keeps two of the day's
requests back for the end-of-day pull). Import starts at the moment an account is linked -
history is not fetched.

Disconnecting in Blankee forgets the connection here; to stop SimpleFIN sharing
a bank, also remove the app under *Apps* on the Bridge. The same applies after
deleting a Blankee account: its SimpleFIN credentials go with it, the Bridge
account is untouched, and a new Blankee account simply creates a new Setup
Token there (tokens are single-use but unlimited) - remove the old app entry on
the Bridge to keep things tidy. To turn the feature off for an installation,
set `BANK_PROVIDER=null` in `.env`.

## AI categorization (Claude)

Optional, per person, and off until they switch it on. With a bank linked,
Blankee can ask Claude to pick a category for each imported transaction the
merchant memory does not already know - on the person's **own Anthropic API key**, so they
control it and pay Anthropic directly from usage credits bought in advance. At
today's prices that is roughly 25¢ per 1,000 transactions on Claude Haiku 4.5 -
a few cents a month for most users - but Anthropic bills by usage and
changes its prices, so treat that as an estimate. A Claude Pro or Max
subscription does not include API access; the key comes from
[platform.claude.com](https://platform.claude.com/) under *Billing* then
*API keys*.

The wizard (step 4, only after a bank is linked) and the **AI Categorization**
section of the Settings page hold the key (encrypted), the model choice, a
**Test** button, the switch, and **Remove key** to disconnect Claude. The
switch cannot be turned on without a tested key and a linked bank account;
disconnecting the last bank turns it off while keeping the key. When it is on,
each pull sends Anthropic one request with the description, amount and
direction of the transactions that came in, together with the names of your
categories. Splitting a charge that Blankee has nothing of its own to suggest
for sends that charge, the names of your categories and your forecasts around
its date (name, amount and date). Nothing else is sent - no balances, no
account details - and
Anthropic's API terms do not use it for training. A transaction the merchant
memory already knows is not sent at all. To turn the feature off for an
installation, set `ENRICHMENT_PROVIDER=null`.

## Forgotten administrator password

If email delivery is set up, use the Forgot Password link on the login page.
If it isn't, reset it like this:

1. Open the window by writing a fresh value - today's date is a good one - to
   the **root-owned** server configuration:

   ```bash
   sudo sed -i "s/^RESET_ADMIN_PASSWORD=.*/RESET_ADMIN_PASSWORD=$(date +%F)/" \
        /etc/blankee/blankee.conf
   ```

   Not `blankee.conf` beside `.env`. That file belongs to the web server, and a
   flag that hands out the administrator password must not be one the web
   server can set; writing `RESET_ADMIN_PASSWORD` there does nothing.

   Under Docker everything in the container runs as one user and there is no
   separate root file, so create it for the occasion (it goes away with the
   container, which is fine):

   ```bash
   docker compose exec app sh -c \
     'mkdir -p /etc/blankee && echo "RESET_ADMIN_PASSWORD=$(date +%F)" > /etc/blankee/blankee.conf'
   ```

2. Open the site - the recovery page is now the landing page.

3. Set a new password, then sign in with it.

The window closes itself at step 3: the application records the value it
consumed (`RESET_ADMIN_PASSWORD_USED` in its own `blankee.conf`) and stays
closed until the root file holds a value it has not seen. So to use this again
later, write a *new* value, not the same one. While it is open, anyone who can
reach the site can set the administrator password, so confirm it closed:

```bash
grep '^RESET_ADMIN_PASSWORD' /etc/blankee/blankee.conf /var/www/budget_env/blankee.conf
```

The `_USED` value in the second file should equal the value in the first.
