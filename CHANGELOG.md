# Changelog

Notable changes to Blankee. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[semantic versioning](https://semver.org/): patch for fixes, minor for features,
major for anything that breaks an existing installation's data or configuration.

Headings are `## <version> — <YYYY-MM-DD>`. Nothing in the application parses
this file; the admin console links to it, it does not read it.

## 1.77.1 — 2026-12-13

### Fixed

- A phone the push relay no longer knows is dropped from the account. It was
  tried again, and refused, with every notification. One still in use
  registers itself again when the app is opened.

## 1.77.0 — 2026-12-13

### Added

- **Paid back, for one charge.** Any charge the bank brought in, from checking
  or a card, can have somebody paying part of it back without a recurring
  plan: who, how much (an amount or a share) and the day it is due. A button
  beside the scissors on the daily view opens it, confirmed or not, and so
  does one in "Did these come through?", on each part of a split charge too.
  The charge keeps its cost; what is due is forecast as income on its day and
  waits like a bill. A plan's half is shown and changed in the same place.

- **One transfer for several things.** $485 from someone who owes the month's
  $410 and $75 for groceries is filed as both: an entry for each, waiting as
  one row to confirm, and undone with the scissors. The 1.75% Venmo, Cash App
  or PayPal keeps of an instant transfer is allowed for.

### Changed

- In "Did these come through?" the Split button is a pair of scissors, and
  Confirm has a line of its own under the category.
- Money coming in settles a payback only when it is close to it - within a
  quarter of it, or $5. A small payment used to settle a large one whenever
  nothing else was expected.

### Fixed

- A share paid before its bill was charged was expected a second time once
  the bill came in. The next bank sync takes out one that was.
- Money the bank brought in for a Wages category took whatever was planned
  there nearest to the day, so a payback was told apart from the month's own
  money by its date and not by its amount.
- Income weeks ahead of what is planned settles it only when it is about that
  amount: $30 was next month's $410 once this month's had been paid.
- A payback no longer counts when asking whether a wage has changed.
- Confirming money received into another category lost the forecast it had
  been taken for, until the next time the data was loaded.
- "back from" a bill, and its lock, went from the daily view when the page
  redrew itself after a change.

## 1.76.2 — 2026-12-09

### Fixed

- Recurring Credit Expenses: each card's search box was a sliver. It is the
  same size as the other recurring pages', on the right above its table, and
  the full width on a phone.
- The add button on Recurring Expenses is the same size as the one on
  Recurring Income.

## 1.76.1 — 2026-12-09

### Changed

- **Search results are coloured by what they are:** income teal, expense
  orange, a credit card's grey - on the row's edge, its icon and its amount.
  Categories, groups, credit accounts and bundles now say which they are too.

### Fixed

- The search box on the recurring pages sits on the right of its table again,
  where Manage Categories and Credit Accounts have it, and is wide enough for
  its own placeholder.

## 1.76.0 — 2026-12-09

### Added

- **Paid back by.** A recurring expense can name who pays part of it back:
  an income category the money comes into, and a share of each occurrence
  (50%) or a fixed amount - more than one person if it is shared further.
  The plan keeps its full cost, because that is what leaves the account, and
  each payer's part is forecast as income on the same day. It waits like a
  bill until it arrives, whatever kind of income its category is.
- When a bill's charge comes in, a share follows what it really cost: 50% of
  a $1,150 charge expects $575. Confirming the charge shows what is expected
  back and takes what is really coming instead.
- Money coming in settles whichever forecast its amount is closest to, so a
  payer's share and their own regular income in the same category are told
  apart. The day view marks it "back from" the bill; Summary keeps it out of
  the category's own periods.
- Deleting an income category something is paid back into says so first.

## 1.75.1 — 2026-12-09

### Fixed

- **Variable income that arrives late is still expected.** A Variable income
  forecast nothing has come in against used to be dropped the day after its
  date, so a payment a few days late paid the next month's forecast and that
  month's money disappeared from the projection. It now moves forward like a
  bill until the next one is due, a payment settles the oldest one still owed,
  and Summary counts it in the month it was owed for. A forecast something
  came in against is still released on its date: the amount varied, it was
  not late.

## 1.75.0 — 2026-12-03

### Added

- **Search, in the nav bar.** A magnifying glass, leftmost of the icons on
  the right, that opens into a field. It looks through entries and what is
  planned, categories and groups, recurring entries, credit and bank
  accounts, bundles, jobs, notifications, pages and settings - by name, by
  what the bank called it, by amount or by date, in any order ("rent dec",
  "wayfair 1814"). An entry shows its date and opens the day view on its
  own row, boxed in red for a moment; anything else opens its page, on it.

### Changed

- The day view shows a card that has nothing on it when a search result is
  one of its entries.

### Fixed

- **A category, group, card or bundle name with HTML or quotes in it is shown
  as typed.** The day, week and month views, the month overview, the summary,
  the category pickers, the bundle editor, the confirm prompt and the split
  editor mishandled it: drawn as markup, or cut at the quote. So did a bank's
  name in the reconnect dialog and a basket's in Loaf.
- Accepting a suggested recurring entry asked about it with the bold's tags
  showing.
- The evening prompt, the split editor opened from it, the balance check, the
  question whether a recurring entry has changed and the suggested recurring
  entries show the currency chosen in Settings. They always showed dollars.

## 1.74.0 — 2026-12-03

### Added

- **Claude suggests a company's first split**, for anyone with AI
  categorization on. Opening the split editor on a charge with no saved
  split, and no set of bills that adds up to it, asks Claude and fills the
  lines in. A bill's line takes its own forecast and the lines always add
  up; nothing is saved until Save split, and anything typed first stands.

### Changed

- **What Claude is sent.** Only for such a suggestion: the charge, the names
  of the categories it may go to and the forecasts near its date (name,
  amount, date). The settings panel and the README say so.

### Fixed

- **Choosing the line that takes the rest no longer moves money.** On a
  split already saved, or with an amount typed, moving "Takes the rest" to
  another line put the whole charge on it. The amounts now stay as they
  are; the choice only says which line takes any difference from then on.

## 1.73.0 — 2026-12-03

### Added

- **One bank charge, several categories.** Rent and utilities taken in one
  payment, two wages in one deposit: Split, on a bank row in the confirm
  prompt, files it under a category for each. One line takes what the
  others leave, so the lines always add up to the bank's figure. A bill's
  line settles the occurrence nearest the charge; an allowance's draws on
  its period. Works on checking, income and card purchases, and for one
  payment covering two cards.
- **Splitting what is already confirmed.** On the daily view, entries the
  bank brought in carry a scissors button, which opens the same editor and
  can put a split back as one entry. The date and the total never change.
  It warns when a bill was already paid by another entry.
- **A company's split is remembered**, as categories rather than amounts:
  the next charge arrives already split, its bills at their forecasts and
  the rest on the line that takes it, waiting to be confirmed. It arrives
  unsplit, with the lines offered, when a forecast is missing; and as the
  one bill it is when it matches a single bill exactly.
- **A split is offered** when the bills nearby add up to a charge to the
  cent, and only one set of them does.

### Changed

- The database gains `linked_transactions.split_parts` and
  `category_memory.split_lines`, both nullable. The previous release reads
  a split row as imported, under its first line.
- A split charge is left out of Suggested recurring: its total is nobody's
  recurring amount.

### Fixed

- **The week and 3-month pages follow the confirm prompt.** They hold a
  week's entries as one sum, so a category changed in the prompt stayed
  where it was until the page was reloaded. They now reload by themselves
  once no dialog is open and nothing is being saved.
- **Signing in after the new year, with a credit card.** Extending the
  cards' monthly balances used a connection it had already closed, so
  sign-in answered with an error, every time, and the months were never
  added.

## 1.72.6 — 2026-11-25

### Fixed

- **The payment plan opens from its notification and stays open.** The
  page's own prompts - entries to confirm, the balance to check - opened
  as the page loaded and took the same dialog over, so the plan appeared
  and vanished. A dialog already open now keeps the screen, and the
  prompts wait in the nav.

## 1.72.5 — 2026-11-25

### Fixed

- **A card's interest charge posted the day before its statement closes
  answers that statement.** It was filed under the statement before, which
  already had its charge, so the month it belonged to was projected again
  and the card carried the interest twice until someone deleted the extra
  one. The bank's charge now goes to the statement date nearest the day
  it posted, before or after.

## 1.72.4 — 2026-11-16

### Fixed

- **The app's icon shows the right number of unread notifications.** It
  was only set when a new notification arrived or the app was opened, so
  reading or deleting notifications in a browser left the iPhone's badge
  wrong until then. Whenever the unread count changes - one read or
  deleted, all marked read, a notification the app withdrew - the server
  now sends the new number to the phone, silently. Through the push relay
  that needs the relay's new `/v1/badge`; with an older relay the badge
  waits for the app, as before.

### Changed

- **The push relay learns one more thing: the unread count.** `/v1/badge`
  takes a device's token and secret and the number to show, and passes it
  to Apple as a badge-only push with an hourly limit of its own
  (`RELAY_BADGE_HOURLY_LIMIT`, default 120). The count is not kept.
  `relay/README.md` says so. The relay also no longer forgets a device
  when Apple refuses a push for a reason that is not about the device.

## 1.72.3 — 2026-11-16

### Fixed

- **A card payment the card posts before checking does is no longer
  counted twice.** When the card company posted a payment first, the
  morning balance check - which leaves forecasts out - saw the card owing
  less than the budget's real entries and wrote the difference onto the
  card as a correction, while the payment's forecast went on paying the
  card as well; a payment plan on the card then read it as overpaid. The
  check now allows for a payment the card has and checking has not sent,
  for up to 7 days. If checking sends it in that time it is matched as
  usual; if not, it came from somewhere else, and it is recorded on the
  card as a payment, taking the place of the payment forecast nearest it.

### Changed

- **A payment plan pays what you tell it to.** "Monthly payment" (was
  "Maximum payment") now pays exactly that amount every month, with only
  the last payment smaller. It used to work out the least payment that
  cleared the card in the same number of months - 350.00 became 343.57 -
  and a bank paying the 350.00 made the plan look overpaid every month.

## 1.72.2 — 2026-11-13

### Fixed

- **A payment plan takes the card to $0.00 and stops there.** A card that
  had had a plan before could carry old payment forecasts that no
  recurring payment owned any more - left by two saves of one plan at the
  same moment - and a new plan only took away the ones it could find by
  their payment. The ones on the plan's dates were overwritten; the ones
  after its last payment went on paying the card, past $0 and below it.
  A plan now clears every forecast of the card's payment from its first
  payment on that belongs to nothing, before it writes its own, and brings
  the payment's planned amounts on the summary's bills in line with it.
  Re-applying an affected plan clears what an earlier one left.
- **A plan is saved once.** A second save of the same card's plan while
  one is still running is refused, and the dialog sends only one.
- **A new recurring entry keeps the id it was given.** When the
  background save gave a new recurring income, expense or card charge its
  real id, it looked the row up again by its category, date and amount,
  and two saves at once could hand two of them the same id, or leave
  their forecasts on an id that no longer existed. The id now comes from
  the save itself, one save per person runs at a time, and a temporary id
  written back by a request still running is put right on the next save.
- **An expired cache no longer erases data.** A change saved just as a
  person's cached data had expired started their list from nothing, and
  the next background save then deleted every other recurring entry,
  bucket, card payment or group they had. Such a write now reloads the
  list from the database first, and the save puts back anything a list
  started from nothing would have deleted.

## 1.72.1 — 2026-11-10

### Changed

- **Bundles shows its arrows only when there is another bundle to go to.**
  With one bundle, or none, the previous and next arrows are gone.

## 1.72.0 — 2026-11-10

### Added

- **What the symbols mean.** A "?" at the bottom of the side menu opens a
  legend of the symbols on the page: on Day, Week and Month every little
  circle the calendars use (on Month Overview and Year, the ones they
  draw), each shown as it appears and all at one size; on the recurring
  pages how often an entry repeats, raises (price changes on expenses) and
  the buttons on a row; on Categories and Credit Accounts their icons and
  buttons. The recurring pages' old inline legend is gone.

## 1.71.0 — 2026-11-10

### Changed

- **The Today button has its own turn.** In Day, Week, Month, Month
  Overview, Year and Loaf's month view, the page shrinks away as the one
  for today grows into its place, rather than the new page simply
  appearing.

## 1.70.8 — 2026-11-10

### Fixed

- **Upcoming Bills no longer counts one week's spending twice.** An
  allowance whose last week had no record left showed the following
  week's spending as its own - $191.93 of Groceries, bought on Nov 8,
  against both Nov 6 and Nov 13. A bucket's date is the end of its week,
  and the Summary now reads it that way.

## 1.70.7 — 2026-11-09

### Fixed

- **Week and Month turn without jumping back.** Right after the page
  landed it could flick back to mid-slide for a frame and then land again.
  The work of filling in the new page's totals and fitting its text to the
  cells now happens before the slide starts, so nothing interrupts it.

## 1.70.6 — 2026-11-09

### Fixed

- **No blink after turning the page in Week and Month views.** The rows'
  stripes and this week's highlight snapped in once the slide was over,
  and a blurred loading screen came down over the page until its totals
  arrived. The new page now slides in already drawn.

## 1.70.5 — 2026-11-09

### Fixed

- **Moving a bank charge off an allowance gives the allowance its money
  back.** The daily pull guesses a category for each charge and spends it
  straight away. Answering with a different category after that
  allowance's week was over moved the charge but left it spent against the
  week, so the Summary page's last occurrence showed the week far
  overspent - $343 of Gas against a $55 week, for a $290 charge that was
  car repairs.
- **A bank charge moved into an allowance counts against its week** even
  when the week's plan is already spent. It was left out of the week
  altogether.

## 1.70.4 — 2026-10-31

### Fixed

- **A swipe turns one page, once.** Letting go of a swipe could start the
  slide over from the beginning, or jump on a page past the one dragged in.

## 1.70.3 — 2026-10-31

### Fixed

- **The nav and calendar bars stay on screen while a page turns.** In the
  iOS app, scrolled down, they vanished for the length of the turn.

## 1.70.2 — 2026-10-31

### Fixed

- **Turning a page scrolled down no longer slides it over the bars.** In
  the iOS app the old and new pages were drawn over the nav bar and the
  calendar bar while they slid. They now pass under both, as they do at
  the top of the page.

## 1.70.1 — 2026-10-31

### Fixed

- **A swipe turns the page under the finger.** Swiping to the next or
  previous week, month or year flung the old page off and slid the new one
  in after it, so the old page never travelled with the new. Now the next
  page comes in as the finger moves, the old one going with it, however
  slowly: let go past a fifth of the way and it finishes the turn, short of
  that and it slides back - in the iOS app as in the browser.

## 1.70.0 — 2026-10-31

### Changed

- **Dialogs grow out of what opened them, and go back into it.** A dialog
  opened by a click, a tap, or Enter on a button grows out of the exact spot
  that was pressed, and closing plays the same thing backwards, into that
  spot. A dialog that opens by itself - on load, after a sync - eases in
  from its centre and back. Every dialog does this, the pending transactions
  one included, which no longer flies in and out of the corner on its own,
  and the Buy me a coffee window.

### Fixed

- **Add Bundle looks like the other Add dialogs** - the same field and the
  same Cancel and Create buttons as adding a category or a group.
- **Editing a category no longer drops its Group row as the dialog closes.**
- **Loaf: a job with no baskets yet** shows the "Nothing to show yet"
  banner, with a link to add its first basket, and the job switcher stays
  there to move to another job - it used to answer with an error.

### Removed

- The Paid and Unpaid (Received and Pending, for income) items in the
  recurring pages' legend.

## 1.69.0 — 2026-10-31

### Changed

- **The dashboards turn like pages.** Moving to the next or previous week,
  month, quarter or year - in Day, Week, Month, Month Overview, Year
  Overview and Loaf's month view - slides the old page away while the new
  one slides in, the two together at the same speed, sideways from the
  arrows and a swipe and up or down when Day view is scrolled past the end
  of a week. Neither fades any more.
- **Bundles turn too.** Previous, next and picking a bundle from the list
  turn the page the same way, the old bundle sliding away as the new one
  slides in - in place now, without loading a new page, so nothing else on
  the screen blinks.

## 1.68.1 — 2026-10-31

### Changed

- Day view no longer shows a "Keep scrolling" label while you scroll past
  the end of a week; the scroll still takes a deliberate pull.

## 1.68.0 — 2026-10-30

### Added

- **Day view scrolls from one week into the next.** Keep scrolling down
  past the last day and the next week opens at its top; keep scrolling up
  past the first day and the week before opens at its bottom. It takes a
  deliberate pull past the edge - a hint says what is about to happen as it
  builds - and one gesture never skips two weeks. On a phone, dragging on
  past the end does the same.
  The week slides in up or down, the way the page was moving, rather than
  sideways as it does from the arrows.

## 1.67.2 — 2026-10-24

### Fixed

- **One "Due today" notification at a time.** Each day's reminder of the
  bills due now replaces the one before, read or not, instead of piling up
  in the list. Any already stacked up go the next time one is sent.

## 1.67.1 — 2026-10-23

### Fixed

- **A card's interest charge from the bank can be put in Interest Charge.**
  The entries prompt left the card's Interest Charge category out of the
  list, so the real charge the bank posted could only go somewhere else -
  and the card then carried it and the projected one. It is offered now for
  that card's own rows, and confirming it there answers that statement: the
  projected charge goes and the card is charged the bank's figure once, even
  when the bank posts it a day or two after the statement closes. The
  guesser can learn it too.

## 1.67.0 — 2026-10-23

### Added

- **Income in Upcoming Bills.** The Summary page's list shows your recurring
  income beside the bills, tinted teal: a paycheck reads Received or
  Expected, variable income how much has come in and how much is still to
  come. The filter has a new Type choice - All, Bills or Income - and
  "Paid from" now applies to bills only. Income can be pinned like a bill.
- The iOS widget's feed (`/api/widget/upcoming-bills`) sends the income rows
  to an app that asks for them (`?income=1`), each row saying whether it is
  income or a bill; an older app still gets bills only.

## 1.66.0 — 2026-10-19

### Added

- **Loaf asks for your employer's balance on payday.** On each payday of a
  job, Loaf shows its figure for the job's accruing baskets and asks what
  your employer shows. Change any that differ and Loaf records the
  difference as one "Balance correction" on that payday, so everything
  after it starts from your employer's real figure. A correction never
  changes how much any period accrues. "Later" asks again next time you
  open Loaf; each payday is asked about once.
- A new column, `loaf_baskets.balance_checked_on`
  (`install/sql/add_loaf_balance_check.sql`), remembers the last payday a
  basket was checked. The update applies it.
- **Jobs in Blankee.** A job - when your pay lands and the hours you work -
  is shared by Loaf and by a recurring income calculated from your pay, so
  Blankee's menu has Jobs too, above Categories: the same page as Loaf's,
  working whether or not Loaf is switched on (baskets stay in Loaf).
  A job a recurring income is calculated from cannot be deleted,
  in either app, until that income stops using it.

### Changed

- Loaf's menu says "Jobs" rather than "Manage Shelves".
- The Jobs page is teal in both apps rather than Loaf's orange, since jobs
  belong to both.

## 1.65.2 — 2026-10-19

### Changed

- **The entries prompt's Yes to all, No to all and Skip all show the
  loading screen until they are done.** They answer the list one entry at
  a time, which takes a moment on a long one; the page is covered until
  the last is answered.

## 1.65.1 — 2026-10-18

### Fixed

- On the week and three-month dashboards, the category buttons' menus
  opened under the table beside them - the current week's outline, the
  badges and the figures showed through. They open over all of it again.

## 1.65.0 — 2026-10-18

### Changed

- **The week and three-month dashboards keep their headers in view.** The
  month and year, the category buttons under them, and the row of dates
  stay at the top as you scroll down, under the nav bar, with the current
  week's outline and its T on the dates.
- The category buttons on those two pages sit together in a tab under the
  month heading, and hovering a date enlarges just the date - not the
  bank-sync marker on it.

## 1.64.0 — 2026-10-18

### Changed

- **A recurring that has ended stops being recurring.** The day after its
  end date, on your own calendar, a recurring income or expense - or a
  card's - is removed, and the category is a plain category again, as Stop
  Recurring leaves it. With raises or price changes, only the ones that
  have run their course go, and the one in force becomes the recurring,
  with the changes still to come under it. The entries it made all stay.
  One whose last forecasts are still waiting to be confirmed waits for
  them, so an unanswered bill is still asked about as a bill.

## 1.63.0 — 2026-10-18

### Added

- **A payment plan tells you when it no longer pays the card off.** A plan
  pays fixed amounts on fixed days, and it already covers the card's own
  recurring charges. Anything else - a purchase, a payment made by hand, a
  payment skipped or changed - leaves the card owing at the end of the plan,
  or paid past zero. Whenever the card's balances are worked out again,
  after an edit, an entry confirmed or the morning bank pull, the card's
  forecast on the plan's last payment day is checked. More than a dollar
  off either way, and you get one notification saying by how much, which
  opens Credit Accounts with the plan dialog ready to adjust. While it
  stays off, the notification's figure keeps up without notifying you
  again; if the card comes back on track, it goes away by itself.
- The plan dialog opens on the plan the card already has: the same maximum
  payment, or the months left to the same last payment.
- "Payment plan off track" can be switched off as an email under
  Notifications in Settings, like the other kinds.
- **A payment plan ends at exactly $0.00.** Its payment is the least whole
  cent that clears the card, which used to leave the card a few cents in
  credit; the last payment is now that much less, and the plan dialog says
  so ("the last one $143.47").
- Applying a plan clears the card's "plan is off" notification at once,
  the bell's unread dot included.
- **The bell's list shows every notification in full.** It cut each one at
  two lines, which often lost the figure the notification was about. The
  list is longer now, and scrolls if it would run past the screen.
- A new table, `payment_plans` (`install/sql/add_payment_plans.sql`), holds
  one row per card with a plan. The update applies it.

### Changed

- **The bell's notification about bank transactions keeps to the count.** It
  now says how many are waiting to be checked, and the number goes down as
  you confirm them; once the last is confirmed, it disappears. When the next
  pull brings more while it is still there, that same notification is
  updated and shown as new again, rather than a second one being added.

### Fixed

- On the Summary page, a graph whose point for today was its highest cut
  the "Today" label off at the top. The graphs leave room above for it.

## 1.62.1 — 2026-10-18

### Fixed

- **A card created with a recurring payment was paid twice a month.**
  Adding a credit account with a recurring payment - or turning the
  recurring payment on for one that had none - put each payment on the
  card twice, so the card's forecast fell twice as fast as its payments.
  Each payment now reaches the card once.
- **A change to a card's payment left the old payments on the card.**
  Scheduling a change to a card's recurring payment that moved it to
  another day kept paying the card on the old day as well, and undoing a
  change kept its payments on the card after the old ones came back. The
  card now loses the payments the change takes away, and its balance is
  worked out again straight after the change.
- **A card's payment can be made recurring from Recurring Expenses.** The
  page's category list left out the cards' payment categories, so a card
  payment could only be set to repeat from a dashboard. They are in the
  list now, as they are on the dashboards.
- **The Summary page's graphs open on today.** Each graph scrolled to today
  as it was drawn, but putting the sections in your order afterwards moved
  them on the page, which scrolled every graph back to its first day.
- This release does not remove extra payments a card already carries from
  either. Applying a payment plan to the card rebuilds its payments from
  the plan's first payment on.

## 1.62.0 — 2026-10-18

### Added

- **A payment plan for a credit account.** The new button on each row of
  Credit Accounts works out equal monthly payments that clear the card -
  from the most you can pay a month, or from how many months you want it
  paid off in - and shows the payment, the dates, what it costs in interest
  and what happens after, before anything is saved. Applying it writes the
  plan as the card's payment category's recurring expense: a change to the
  recurring payment it has from the first plan payment on, payments before
  then left as they are, or a new recurring payment if it had none. A plan
  replaces any change already scheduled from that date, an earlier plan
  included.
- The plan is worked out on the card's own forecast - its charges, its
  statement cycle and the grace period it already projects interest with -
  so the card's forecast reaches $0 on the last plan payment, give or take
  a few cents in your favour. The card's own recurring charges are part of
  the plan, and once it is paid off a smaller payment carries on to cover
  them; with no recurring charges the payment simply ends.

### Fixed

- The credit accounts table no longer runs past the edge of a phone screen;
  the delete button at the end of each row was partly cut off.

## 1.61.0 — 2026-10-18

### Changed

- **The side menu stays open on a wide screen.** From 1175px wide - room for
  the page and the menu beside it - the menu is open from the moment a page
  loads, standing on the left under the nav bar, and the page moves over to
  make room. Clicking elsewhere, Escape and the other menus no longer close
  it; the menu button tucks it away (and Blankee remembers that) and brings
  it back.
- **The menu opens under the nav bar at every width.** The bar now runs the
  full width of the window, so its menu button and logo head the menu, and
  the version has moved down to the menu's footer. On a narrower screen it
  is still the drawer: it slides over the page, blurs what is under it, and
  a click outside or Escape closes it.
- The side menu has dividers under Dashboards and under Bundles, so its
  three groups - where to look, what to plan with, and the settings - read
  as groups.

### Fixed

- **The entries-to-confirm button reacts at once.** Clicking it waited for
  the list to come back from the server before the button bounced and the
  dialog grew, and closing the dialog waited for a count before it shrank
  back into the button. The button now bounces the moment it is pressed -
  its bounce had also stopped playing under the pointer - the dialog opens
  with the list the page already has, and it shrinks the moment it is
  closed. The button's bounce and the dialog's growth now run together, as
  do the dialog's shrink and the button popping back, rather than one
  waiting for the other. Pressing it several times in a row opens it once
  instead of tangling several openings together, and reopening it straight
  after closing without answering anything is immediate.

## 1.60.0 — 2026-10-18

### Added

- **A notification that arrives while you are using Blankee opens the
  notifications list** under the bell, with the new one on top - on every
  device you have the app open on, not only the one where it was raised.
  Only for notifications that come in while the app is open: nothing that
  was already waiting when you signed in opens it, a tab in the background
  or a window behind another waits until you come back to it, and it never
  opens over a dialog you are using.

### Changed

- **The projected overdraft is one notification that keeps itself up to
  date.** It used to be a new notification each time the first day below
  zero moved, without the amount, and it stayed after the shortfall had
  gone. Now there is one, titled **Projected Overdraft** and pinned to the
  top of the notifications page and the bell's list: "Based on your data,
  your balance may go below $0 on October 20, 2026. Balance: -$75.20." It
  changes as your entries change and disappears when there is no shortfall.
  Whenever it appears or changes, the bell's list opens on every device you
  have Blankee open on. It is emailed and pushed when it first appears or
  its day moves, not each time the balance does. It has no delete button,
  and Clear Read leaves it - it goes when the shortfall does.

### Fixed

- The Day view's floating "Today" flag no longer sits on top of the blur
  behind an open notifications or profile menu.

## 1.59.1 — 2026-10-18

### Fixed

- **Notification emails go to the person they are for.** Every user's
  notification emails were being sent to the server's own mailbox - the
  address mail is sent from, set up in the admin console - rather than to
  the user. On an install with more than one person, that put one person's
  bills and bank activity in someone else's inbox. Each email now goes to
  the account's own address, and only there: no copy to the mailbox, and
  nothing at all for an account with no address.

## 1.59.0 — 2026-10-17

### Fixed

- **A card payment on its way no longer throws the card's balance off.** A
  payment to a linked card reaches Blankee the day it leaves checking, but
  the card company posts it a day or three later - and in between the
  morning's balance check saw the card owing more at the bank than in the
  app, and wrote the payment off as a correction, then wrote it back once
  the card posted it. A payment that has left checking in the last week and
  has not yet shown up on the card is now counted as on its way, so the card
  balances without either correction.
- **A card's interest charge no longer shows twice.** If two projected
  charges ever landed on the same statement date, the second was never
  noticed again, and stood beside the real one every month. The next
  recalculation now removes the extra one.

### Changed

- Payments and refunds arriving on a linked card are now kept with the
  bank's transactions (still never added to your budget), so Blankee can
  tell when the card has posted a payment.

## 1.58.1 — 2026-10-17

### Fixed

- **A bank pull no longer loses its place when you are away.** The daily
  pull runs while you are not using the app, and the fetch from the bank
  can take a minute; if your five minutes of inactivity ran out during it,
  your cached data was cleared under the pull. The transactions then went
  in without using up the forecasts they matched - so both counted - and
  without the links the "Did these come through?" prompt shows them by.
  The pull now keeps your data loaded from start to finish.

## 1.58.0 — 2026-10-14

### Added

- **Upcoming Bills on the iPhone home screen.** A new endpoint,
  `/api/widget/upcoming-bills`, serves the Summary page's list - every bill
  and bucket with its last and next occurrence, your pinned bills first,
  and the "as of" date - to the iOS app's new Upcoming Bills widget, which
  has the page's filter as buttons of its own. Needs the iOS app's next
  build.

### Changed

- The Summary page's Upcoming Bills rows are built in one shared place
  (`_summary_bill_sources` / `_summary_bill_rows` in app.py), so the page and
  the widget cannot drift apart.

## 1.57.0 — 2026-10-14

### Added

- **Upcoming Bills says "as of" the last bank sync** when an account is
  linked: the day the bank has filled in up to, the same day entries are
  locked up to. Bills paid on a linked account after it show once the bank
  posts them.

## 1.56.0 — 2026-10-14

### Added

- **Arrange the Summary page.** An **Arrange** button above the page lets
  you drag its sections - Balance Trend, each card's graph, Savings Trend
  and Upcoming Bills - into the order you want, and hide any of them (the
  Short-term Buffer card too) with the eye on its header. Hidden sections
  come back while arranging, dimmed, so they can be shown again.
- **Pin bills to the top of Upcoming Bills** with the pin on the left of
  each row.
- **Filter Upcoming Bills** from the filter on the section's header: by where
  it is paid from (your budget or a credit card), by kind (bills, or buckets
  you spend down), and by this month (unpaid - due this month or overdue -
  or already paid). The button counts the filters in use.
- All of it is saved to your account, so the page looks the same in every
  browser you use.

## 1.55.0 — 2026-10-13

### Added

- **Wages calculated from your pay** - optional: a Wages recurring income
  (on the Recurring Income page and the dashboards' add form) is now
  **Simple** or **Advanced**, right under its type. Simple is what it always
  was, one fixed amount. Advanced works each paycheck out from your job:
  - **Hourly**: the hours you actually work in each pay period times your
    rate, with overtime past 40 hours a week at 1.5x and paid holidays as
    options; **Salary**: your annual or monthly salary, spread over the
    job's paychecks (26 every other week, 24 twice a month) and docked for
    unpaid time off.
  - Then your **take-home percentage**, so the forecast is what reaches the
    bank - to as many decimals as your pay stub gives (up to 8).
  - The job is Loaf's - your working week, the holidays you get and the
    time off you book there - edited right from the form. It now also knows
    how many days after a pay period closes the money arrives, and that a
    payday on a weekend or bank holiday moves to the business day before
    (or after).
  - Each paycheck is forecast at its own amount - a Thanksgiving week pays
    less, a Christmas payday lands on the 24th - and the form previews the
    next six before you save. The table shows the rate with the typical
    paycheck under it. A raise on such an income changes the rate from a
    date, keeping the job.

### Changed

- Loaf calls a job a **job** everywhere now - its Manage page, its month
  view and the job form - instead of "shelf".

### Fixed

- On the recurring pages, closing a raise or price-change dialog by
  clicking outside it left the next Edit acting as a raise or price change -
  saving it scheduled a change instead of editing. Edit now always opens as
  an edit.

## 1.54.0 — 2026-10-12

### Added

- **Bank suggestions in setup.** When you connect a bank while setting up,
  the categories step now shows what Recurring > Suggested would - the
  charges that come from the same place, for the same amount, on a steady
  schedule - above the recommended categories, in the same cards. **Make
  recurring** adds one to your income or expense categories, filled in and
  editable like the others (a card's charge is marked with its card);
  **Not recurring** sets it aside for good. They are created with the rest
  at the end, and the bank's next charge from each place lands in its
  category. While the bank's last three months are still being read, the
  step says so and fills in when they arrive.

### Fixed

- Expense categories created by the setup wizard now reach your credit
  cards too, as every other way of creating one already did. A bank linked
  in setup made its cards before the categories existed, so the cards could
  be left without them.

## 1.53.0 — 2026-10-12

### Added

- **A new category goes into the group it belongs in.** With AI
  categorization on (Settings - the same switch, verified key and linked
  bank the bank's categorizing needs), creating a category asks Claude which
  of your groups it fits, files it there, and says so: "AI put "Netflix" in
  Streaming", with **Show** to find it in Manage Categories. That works
  wherever a category is made - Manage Categories, the dashboards, the
  recurring forms, Suggested recurring. When no group fits, or the AI is off,
  it lands Ungrouped as before. Only the new name and your group names are
  sent.
- **Search on Manage Categories and Credit Accounts**, the same box the
  recurring pages have. Each list narrows as you type and its groups follow;
  dragging to reorder is paused while a search is on.
- **Groups can be searched too**, on Manage Categories and the recurring
  pages: a group's name shows the group with everything in it.

### Fixed

- On the recurring pages, a search now finds categories inside a group you
  had collapsed; they stayed hidden before.
- The clear-search button beside these search boxes now appears while there
  is something typed, as it does on the dashboards; it was never shown.

## 1.52.1 — 2026-10-12

### Fixed

- In Manage Categories, a category made a moment ago could not be dragged
  into a group: it was refused with an error. A new category held a
  temporary id until the background save ran, so the page could be holding
  an id that no longer existed by the time it was dragged. Creating a
  category now saves it before answering, so the page always has the real
  id, and the lookup that should have covered the gap works again.
- A save the app forces before answering now includes category groups and
  the merchant memory too; before, those waited for the background save.

## 1.52.0 — 2026-10-11

### Added

- **Suggested recurring** (Menu, Recurring, Suggested - shown when a bank is
  connected). The bank charges that come from the same place, for the same
  amount, on a steady schedule, and that no recurring category covers yet:
  money coming in, money going out of checking, and each card's charges.
  Each one says what was found - "$11.99 every month on the 7th" - with its
  last few dates, when the next is expected and which category it goes to
  now. Weekly, fortnightly, twice a month, monthly, every 2, 3 or 6 months
  and yearly are recognised; it takes three charges, the schedule has to
  hold, and something that stopped is not suggested. A charge already filed
  under a recurring category is left out.
- So that three months of charges are there from the start, the first visit
  reads the months before the bank was linked - two requests to SimpleFIN,
  in the background, and the page updates when they are in. They are used
  for suggestions only and never become entries. The daily pull is
  unchanged.
- **Make recurring** opens the recurring form filled in with what was found,
  starting at the next expected date, with a choice of a new category (named
  after where the charges come from) or one you already have. Once saved,
  the bank's next charge from there lands in that category and settles its
  forecast; charges already in your budget stay where they are. **Not
  recurring** stops that charge being suggested again.

### Changed

- A page can now ask the change poller to reload as soon as the data
  changes, rather than on the next touch - for a page that is only waiting
  on work done elsewhere. Suggested recurring uses it while it reads the
  bank.
- The date helpers the recurring forms share now live once in `script.js`
  instead of a copy in each recurring page. The convert-to-recurring form that
  sat unused in both month dashboards is now the Make Recurring dialog.

## 1.51.1 — 2026-10-11

### Changed

- On the notifications page a notification no longer carries a "Click here to
  view" or "Open the day" link: the whole card is the link, as each row of the
  bell's dropdown is, and opening it marks it read. A card that opens something
  turns pale teal under the pointer, its date tab with it. The read and delete
  buttons keep their own jobs. Emails and phone notifications are unchanged.

## 1.51.0 — 2026-10-11

### Added

- **The bell opens your latest notifications.** A click on the bell in the
  nav bar shows the last five in a dropdown, unread ones marked, with **Go to
  notifications** at the bottom. A notification in the list opens what it is
  about - or the notifications page, if it has no link - and is marked read on
  the way. On a phone the list spans the screen under the nav bar. A new-tab
  click on the bell still opens the notifications page.

### Changed

- On the notifications page each notification's tab shows its date instead of
  the word "Notification", and the read and delete buttons sit in the card's
  corner, so the message starts at the top of the card.

## 1.50.2 — 2026-10-11

### Fixed

- Following the link inside a notification now marks it read, as tapping the
  rest of the card already did. Opening the link in a new tab marks it read
  too, and a notification that was already read stays read.

## 1.50.1 — 2026-10-11

### Fixed

- A recurring with a scheduled price change could not be stopped. Deleting its
  top row was taken as "undo this change", so it brought back an older amount
  that had already ended - each delete made a new row, and the recurring never
  went away. Delete on a category's top row now does what its dialog says: it
  stops the whole recurring, every row of it, keeping past entries. Delete on a
  row nested under it removes just that scheduled change, and its dialog now
  says so ("Remove Change").
- Every click on a recurring row's delete sent the delete twice, which made the
  above worse. One click, one request.

## 1.50.0 — 2026-10-10

### Added

- **A price change with an end date hands back to the old amount.** Schedule
  a change that ends before the amount it replaces would have - a promotional
  price, a temporary rate - and the old amount comes back the day after, until
  its own end. Before, the category simply stopped when the change ran out.

### Changed

- On the recurring pages a category shows the amount in force today on top,
  and any changes still to come under it in date order. Amounts that have ended are no longer listed; their payments stay on
  the dashboards. Worked out on your own date, not the server's.
- A scheduled change reads as part of its category: the category and its
  changes share one stripe colour - the table alternates by category now, not
  by row - and a bar in the page's colour runs down the left of all of them.
  The arrow on a change row is no longer faded.

### Fixed

- Deleting a price change that had already started wiped everything it had
  done, payments already confirmed included, and laid the old amount back
  over those dates as unpaid forecasts. It now stops the change from today:
  what was paid at it stays as it was, and the previous amount runs from today
  on.
- Deleting a change that has not started yet, when the old amount was due to
  come back after it, left two identical rows side by side. They are one row
  again.

## 1.49.3 — 2026-10-10

### Fixed

- A link to a day - the Bills due today notification, a projected shortfall,
  the calendar - opened the day view on that day alone when it was not a
  Friday: a Saturday came up as a week of one day. It opens the whole week the
  day falls in now, scrolled to the day, in either week mode and any
  timezone.
- The scroll to that day could be dropped while the week was still drawing,
  leaving the page at the top. It checks that it landed and tries again for a
  few seconds, and stops the moment you scroll yourself.

## 1.49.2 — 2026-10-10

### Changed

- The Bills due today reminder is a list, one bill to a line, instead of a
  sentence - in the notifications list, on the phone and in the email.
  Line breaks in a notification are kept everywhere it is shown now; every
  other notification is a single line and looks as it did.

## 1.49.1 — 2026-10-10

### Changed

- The Current Status column is gone from the three recurring pages (income,
  expenses, credit expenses). The dashboards are not affected.
- The Every column reads on one line - "1, calendar, 15th" - and drops the
  day below only when the cell is too narrow for both. It takes most of the
  removed column's width; the rest went to the row's action buttons.

## 1.49.0 — 2026-10-10

### Added

- **Bills due today.** A reminder, at a time of day you choose in Settings,
  naming the bills that fall on that day: recurring expenses set up as bills,
  card payments, and on the cards themselves subscriptions set up as bills and
  projected interest. Bills only; allowances are never listed. It arrives in
  the app, on the phone, and by email if that is on, with its own switch under
  Email Notifications like the entries-to-confirm reminder.

### Fixed

- The "spent more than the allowance" notification went out for bills and
  wages too, because a bill is settled in full the moment it is paid and that
  looked like an allowance used up. It is now sent for allowances and variable
  income only.

## 1.48.2 — 2026-09-26

### Fixed

- A card payment the bank brought in was counted twice on the card when a
  forecast for it already existed. The forecast's card-side mirror stood for
  the payment before the bank saw it; the import consumed the forecast on the
  budget side and then added the payment to the card again, so a 79.99 payment
  put the card 79.99 into credit. The card's mirror is now set to what the
  budget holds for that day, never added to, and the day the forecast sat on
  is brought into line as well.

## 1.48.1 — 2026-09-24

### Fixed

- A page reloading to follow a change made elsewhere came back at the top
  instead of where you were. The dashboards scroll the body rather than the
  window, so the saved position was always zero, and the daily view draws its
  days after load and then centres today itself, so a single restore had
  nothing to scroll to. The position is now read from whichever element
  scrolls and put back until the page has settled.

## 1.48.0 — 2026-09-24

### Added

- **Every open page follows the data.** A change made in another browser or
  on another device, the morning bank pull, or a repair is noticed by a page
  that is already open, and the page refreshes on your very next interaction
  with it - a click, a scroll, a touch, the mouse moving across it - keeping
  your place. Pages ask every five seconds while visible, and at once when
  their window comes to the front. Nothing reloads on its own. If you are
  typing in a field at the time, a toast offers Refresh instead, so nothing
  typed is lost.

### Fixed

- The signal behind this existed but was unusable: page-load bookkeeping and
  the update checker's polling counted as changes, so switching it on reloaded
  every other tab. Only real writes count now, and the two recalculations that
  run outside a request (the card balances and the totals) count as well.

## 1.47.3 — 2026-09-24

### Fixed
- A card's first statement in Blankee carries no interest charge. A card that
  arrives with a balance is no longer assumed to have been carrying it: its
  first statement is a first statement, and interest follows only if that
  statement is not settled by its due date - as for a card opened today. It
  used to spread the opening balance across the cycle the card joined in and
  bill it, which put an interest charge on a newly linked card the next
  morning, for a statement that was in fact paid.
- A projected interest charge the pull has moved forward now goes away when
  the cycle stops charging for its statement - the first statement, or a
  cycle settled in time - instead of standing for ever once moved.

## 1.47.2 — 2026-09-24

### Fixed
- A card created from a linked bank account now starts with a Starting
  Balance entry for what the bank says is owed, dated the day it was linked,
  and its balance is computed at once - as a card added by hand does. The
  figure had been kept on the card alone, so the card measured as 0 at the
  next pull and the whole balance was written in as an Uncategorized
  correction: the right total, looking like a purchase.
- The daily pull moves forecasts on a second time after its recalculation.
  A card's first projected interest charge, laid on today's statement date by
  that recalculation, was arriving after the pass that moves forecasts and
  sat there until the next day.
- Linking a bank account to an existing Blankee card (or checking or savings)
  balances it to the bank with open forecasts left out, as the daily pull
  does. A card with a bill due next week was being measured with that bill
  still in, and the link wrote a correction its size.

## 1.47.1 — 2026-09-23

### Added
- Add a bank, on Bank Connections and in Settings. SimpleFIN has no way for
  an app to connect a bank - by design, everything it offers is read-only -
  so the button walks through it: connect the bank on the Bridge, let Blankee
  see it, then Choose accounts again, which fetches the list afresh. Accounts
  Blankee has no record of yet are marked New.

## 1.47.0 — 2026-09-23

### Changed
- A credit account with a zero balance today is treated as dormant. On the
  week and three-month views it behaves like a hidden category: dimmed while
  hidden categories are shown, gone when they are hidden, on the same toggle.
  The day and month views and the summary's graphs leave it out. It is still
  offered when adding an entry, still listed on the Credit Accounts and
  recurring pages, and its bills still show in Upcoming Bills; it comes back
  the day something is on it.

### Fixed
- On the week and three-month views, a category group's own row now dims in
  the columns before the start date like every other row, collapsed or
  expanded. Its colour sits on the row, and the cells were showing it through
  at full strength.

## 1.46.9 — 2026-09-23

### Fixed
- Upcoming Bills: an allowance's "coming up" side is the earliest period
  still ahead or still open - so a forecast the daily pull has pushed to
  today is what is coming up, as an overdue bill's is, and the period before
  it is what just happened. 1.46.8 had put the period today falls in on the
  right whenever its forecast had been moved, and a period overspent before
  it began was being left out altogether.

## 1.46.8 — 2026-09-23

### Changed
- Upcoming Bills: an allowance's two sides are the period being spent now, on
  the left as the one that just happened, and the period after it on the
  right as the one coming up - the same shape as a bill's. The period in
  progress had been on the right.

## 1.46.7 — 2026-09-23

### Fixed
- Upcoming Bills: an allowance's current period is the one the calendar says
  it is, even when that period's record has been released and its forecast
  consumed - which is the usual state of the week a person is in the middle
  of. The recurring template's own dates fill the gaps the records leave, and
  its amount stands in for a period that has no figure of its own. A weekly
  allowance had been showing a stale period from a month earlier as "current".

## 1.46.6 — 2026-09-22

### Fixed
- Upcoming Bills on the summary page shows a paid bill as paid. Its left side -
  the last occurrence - was read from the bucket record, which is deleted the
  moment a bill is paid, so the very thing that side exists to show came out as
  a dash. Both sides are now worked out on the server from where their truth
  lives: a paid bill from the entry that records it, at the figure that came
  through; the one coming up from the forecast still open, on the day it now
  sits; an allowance's current period from its record, and the period before
  it from its record when that is still there, otherwise from the entries that
  fell inside its dates.

## 1.46.5 — 2026-09-22

### Fixed
- The daily pull recomputes each card's balance before comparing it with the
  bank's. It used to compare a stored figure, refreshed only when the pull had
  imported or moved something - so a pull that changed nothing measured
  against whatever the last recalculation left, and after 1.46.4 changed where
  a projected charge counts, a Sync now wrote the stale difference off as a
  correction.

## 1.46.4 — 2026-09-22

### Fixed
- A card's projected interest charge that the daily pull has moved forward now
  counts in the card's balance on the day its row sits, like every other
  forecast, instead of on the statement date where there was nothing to see.
  Until the bank posts the charge the balance matches the bank's, and the day
  the charge shows is the day it is owed. Follows 1.46.3, which kept the charge
  in the balance but on the statement date.
- A recalculation of a card's balances now tells open pages to redraw. A
  repair run outside a page left the dashboard showing the old balance until
  it was reloaded.

## 1.46.3 — 2026-09-22

### Fixed
- A card's projected interest charge, once the daily pull had moved it forward
  past its statement date, dropped out of the card's balance the next time the
  balance was recalculated from a later day - and the morning comparison with
  the bank then wrote the missing amount back in as an Uncategorized
  correction, so the card showed the charge twice. The balance walk now finds a
  moved charge by the statement it belongs to.

### Changed
- The update offer reads "Changelog:" above the release notes, and no longer
  explains what installing does.

## 1.46.2 — 2026-09-22

### Fixed
- On the admin console the Users table ran closer to the card's edges than the
  sections above it. It now sits on the same line as their content, add-user
  button included.

## 1.46.1 — 2026-09-22

### Changed
- The update offer says which version it is - "Update 1.46.1 available" - and
  shows that version's release notes, read from the release itself, above the
  Update button. Both the console's check and the notice an administrator sees
  after the nightly check. "Up to date" names the version too, rather than a
  commit hash.

## 1.46.0 — 2026-09-21

### Added
- A bill or wage that has come through the same new way twice is asked about.
  When a recurring bill or wage is confirmed - in the evening prompt or the
  bank modal - for a different amount, or more than two days from the day it
  was due, and the previous occurrence missed the same way, Blankee asks
  whether the plan should follow it - right there, over the prompt, with a
  two-column comparison of what was forecasted against what came through, one
  row for the amount and one for the day, whichever repeated. The two are
  judged on their own: a bill that has landed on the 13th twice has a day habit
  whatever its amounts did. Change it schedules the change from the next due
  date, the way a raise or a price change is, so nothing already recorded
  moves; Leave it remembers the answer, and the same habit is not asked about
  again. Until it is answered, the recurring page marks the entry. Allowances
  and variable income are never asked about - they differ by design. Weekend
  and holiday slips of a day or two never count.

### Removed
- The recurring-mismatch detection that depended on the old bank provider's
  "this merchant is recurring" enrichment. It has not fired since that
  provider was removed; its badge and table are what the new check uses.

## 1.45.6 — 2026-09-21

### Fixed
- On a credit card's statement date the daily pull could write a negative
  Uncategorized entry the size of the projected interest. The card balance it
  compares with the bank's includes interest the app expects to be charged, but
  the comparison, unlike every other forecast, left that charge in - so interest
  the bank had not posted yet read as the card holding too much, and the pull
  wrote it off. Projected interest is now taken out of the comparison, dated by
  the statement it belongs to even after the charge has been moved on. The
  mistake came in with 1.44.4.

## 1.45.5 — 2026-09-21

### Fixed
- An interest charge could not be deferred. When the statement arrived and the
  bank had not yet reported the charge, the daily pull moved the forecast forward
  a day, as it does with any other bill - and then the interest projection put a
  fresh charge back on the statement date and deleted the one that had moved. The
  charge appeared to sit on the statement date for ever, however many days went
  past. The projection now leaves a charge that has been moved on alone, and
  removes it only when the cycle stops charging altogether or the real figure is
  answered.

## 1.45.4 — 2026-09-21

### Fixed
- The four markers on the corner of an entry cell - the tick, the dash, the
  pending question mark and the days-late count - had drifted apart. They were
  three different sizes, the question mark sat three pixels right of the others
  on the week and three-month grids, and it alone carried a dark ring and passed
  *under* the current-week outline instead of over it. They now share one size
  token and one position, and look like four states of the same thing.
- The "some of this settled" dash rendered as the characters `068` rather than a
  minus sign: the stylesheet held a literal control character where `\f068`
  belonged, written by a script that read the backslash as an escape.
- On the week and three-month dashboards, the columns before the date an account
  was opened are dimmed - but the category group bands stayed at full strength,
  so each dimmed column had bright stripes across it. The group header rows were
  built from a count of columns rather than the dates, so they had no way to know
  which columns were in the past. They do now.

## 1.45.3 — 2026-09-21

### Fixed
- The development setup the README and `CONTRIBUTING.md` tell a contributor to
  copy did not work. It sets `TEMPLATES_AUTO_RELOAD=1`, but Flask reads that from
  its config and never from the environment, so nothing honoured it: a template
  edit stayed invisible until the container restarted, which looks exactly like a
  change that did nothing. The application reads it now. A `.py` change still
  needs `docker compose restart app`, and the documentation says so rather than
  implying otherwise.

### Changed
- The Loaf summary card no longer repeats the Loaf wordmark. The nav bar
  directly above it already carries one, and on a phone the second pushed the
  figure the page exists for further down.

## 1.45.2 — 2026-09-20

### Fixed
- A fresh Docker install could not finish. It sat at "Waiting for MySQL" until it
  gave up, on a database that was already running and healthy. Debian's
  `default-mysql-client` is MariaDB's, and since 11.x it **verifies the server's
  certificate** by default; the `mysql:8.0` image generates a self-signed one, so
  the client refused a connection the application's own Python driver was making
  happily. Nothing in the application was affected - only the entrypoint's wait
  and the migration runner, which are what has to succeed before the first page
  can be served. Existing Docker installs would hit it too, on the next
  `docker compose up --build` that picked up a newer base image.

  The fix tries the strict connection first and relaxes only the certificate
  *identity* check, only when the client reports the certificate as the problem
  and only when it understands how to - Oracle's client does not verify and does
  not know the option, so passing it unconditionally would have broken every
  Debian-package install to fix the container one. The connection stays
  encrypted, and the decision is made once, while waiting, then handed to
  `install/migrate.py`.

## 1.45.1 — 2026-09-20

### Added
- The documents somebody needs to contribute: `CONTRIBUTING.md`,
  `CODE_OF_CONDUCT.md`, `SECURITY.md`, `CONTRIBUTORS.md`, and issue and pull
  request templates. `CONTRIBUTING.md` is the first public home for the
  conventions this codebase actually holds to - Redis-first writes, the colour
  palette, the shared toast and modal, structured logging, and the three places a
  migration has to be registered - with the reason each one exists rather than
  the rule on its own.
- Checks on every pull request (`.github/workflows/checks.yml`): every commit
  signed off, every import declared in `requirements.txt` (installed first, which
  also proves the file still resolves), no Pro-only icon without a Free fallback,
  every migration registered, and every module parsing.
- `install/check_migrations.py`, which checks the migration list against the files
  and the assertions **without a database**, so it can run on a pull request. It
  is worth running before a release too.
- `docker-compose.override.yml.example`: copy it and an edit to a template or a
  `.py` file shows up on the next request instead of the next image build. The
  README's new Developing section walks through it.

### Fixed
- `install/migrate.py` never asserted three columns
  `add_smtp_verification.sql` has been adding to `instance_settings` since it
  landed - `verified_fingerprint`, `verification_sent_at` and
  `verification_attempts` - so `--verify-only` reported a schema correct while
  not looking at them. Found by the new check on its first run.

## 1.45.0 — 2026-09-20

### Changed
- Development happens in this repository now, in the open: changes arrive as
  pull requests and are squash-merged onto `main`. Until now every commit on
  `main` was a release, because releases were published from a private
  repository as one squashed snapshot per version - so there was nowhere here
  for work in progress to live. That repository's history has been grafted onto
  this one, minus the parts that cannot be published, and it is archived.
- **A release is a signed tag**, not a commit on `main`. An installation follows
  the newest `v*` tag that verifies against the signing key it pinned when it was
  installed, so an ordinary merge is no longer offered to anybody as an update.
  A tag signed with any other key, or not signed at all, is skipped and logged as
  skipped. A pre-release tag (`v1.46.0-rc.1`) is skipped on purpose, so one can
  be published for somebody to check out by hand.
- The admin console's update check measures against that same tag rather than
  the tip of `main`, and names it. An installation that has been moved ahead of
  the newest tag by hand is left where it is instead of being reset backwards
  onto it.
- `install/install.sh` says so when it is run from a branch rather than a
  release, and the README's Docker and Debian paths check out the newest tag
  before installing.

### Note for this update only
The updater that applies an update is the one already running, so this release is
installed by the previous, tip-following one. Tag-following starts with the next
check after it lands - nothing to do, but it is why this one arrives the old way.

## 1.44.5 — 2026-09-20

### Fixed
- The daily pull's own documentation still described the run at ten to
  midnight it had before 1.44.1. It runs at six in the morning, in the
  user's timezone, and the file now says so - along with what one pass
  does, in the order it does it.

## 1.44.4 — 2026-09-20

### Fixed
- A pull that imported nothing still corrected the balances. The bank's figure
  is stamped at a moment, often just after midnight UTC, and that stamp was
  read in UTC rather than in the user's own zone - so a balance that was the
  end of Thursday evening was compared against the app's Friday, and the
  forecasts resting on Friday were "corrected" away as money missing. The
  stamp is now read in the user's timezone and the app is measured on the day
  the figure speaks for, never later than yesterday. Balances are still
  matched every day; an older stamp means an earlier day, not a day skipped.
- The bank's balance is money that has moved, so the app's side of the
  comparison no longer counts what is only planned. A bill still due, a
  forecast charge on a card, or a card payment nobody has made yet is left
  out of the app's figure instead of reading as a discrepancy and being
  written into a real entry. A projected interest charge is untouched, since
  the card's projection owns it.

## 1.44.3 — 2026-09-19

### Fixed
- A bank transaction drew down the forecast for the day of the pull rather than
  its own day. The pull files yesterday's purchases this morning, so a Friday
  grocery shop came out of next Friday's allowance. The pull and the confirm
  modal now choose the forecast from the transaction's date.

### Changed
- On a bank-linked account, an allowance is no longer deferred. Once the bank
  has reported every day of its week, what is left of it was not spent, and
  it is released - deferring it kept planning to spend money that was kept,
  and moved one week's allowance into the next. The same holds for variable
  income.
- An unmatched bill or wage on a bank-linked account is deferred to the day
  after the last transaction the bank reported, the first day still open,
  rather than to tomorrow. Only forecasts on days the bank has reported are
  settled this way; later days are left alone until it has. A forecast put
  back because a bank row was re-filed goes to the same day.

## 1.44.2 — 2026-09-18

### Changed
- Money arriving on a linked card - a payment, a refund - is no longer
  imported from the card's feed. The payment reaches the card from the other
  side: the checking feed brings it in as an expense in the card's payment
  category, and that mirrors onto the card the way a typed payment does,
  linked card or not. Both feeds importing it counted the payment twice.

### Fixed
- A card's balance could be "corrected" by the amount of a forecast the same
  pull had just moved off yesterday: the reconcile read yesterday's balance
  before it was recalculated, so the moved bucket was still in it, and the
  difference was written as a negative entry in the card's Uncategorized.
  Card balances are recalculated after deferrals now, before the reconcile.
- Dropping a device token Apple reported dead failed with a missing import.

## 1.44.1 — 2026-09-18

### Changed
- The daily bank pull runs at 06:00 in the person's timezone, not 23:50: the
  bank posts overnight, and a morning pull has the night's postings in the
  budget before the day starts.
- The last sync date - the day up to which a fed account is the bank's - is
  the date of the latest posted transaction the bank reported, not the day
  of the last pull. A pull that brought back yesterday's rows has heard
  nothing about today, and locked it anyway.
- In "Did these come through?", a bank row's category picker offers to
  create a typed name as a manual category or as a recurring one. Recurring
  opens the add-recurring form with the name and the transaction's amount
  filled in, the amount locked; the form's answer is held on the row, and the
  prompt comes back with the row showing the name. Confirming the row is what
  creates the recurring entry, and then files the transaction in it.
- A category picked as Create "x" is made when the row is confirmed, or when
  the daily view's entry is saved - not the moment it is picked. A name typed
  and then abandoned creates nothing.

## 1.44.0 — 2026-09-17

### Added
- Push notifications for every installation, through a relay. Apple only
  accepts a push from the key of the account that signed the app, which a
  self-hosted server cannot have; without `APNS_` settings of its own the
  server now asks the relay at `PUSH_RELAY_URL` (the installer's default is
  `https://push.blankee.io`) to send the nudge. The relay is told the
  notification's id and nothing else - no text, no amounts, no server
  address - and the phone fetches the notification from its own server
  before showing it, with the widget token. The relay's own code and
  installer are in `relay/`. Set `PUSH_RELAY_URL` empty to send no pushes.
- `GET /api/widget/notification?id=` returns one notification's plain text,
  link and the unread count, for the phone. Migration `add_device_relay.sql`:
  `device_tokens` gains the relay secret and the Apple environment the phone
  registers with.

## 1.43.9 — 2026-09-17

### Added
- `GET /api/widget/trends` names each series' low: the exact day, from today
  on, with the lowest value, read from the daily tables. The iOS trend widget
  labels that day and points at the month it falls in; a widget on an older
  server falls back to the lowest month point.

## 1.43.8 — 2026-09-17

### Fixed
- The projected-shortfall notification names the first day the remainder is
  below zero, today included. The check used to start at tomorrow, so a
  remainder already under zero today was announced as tomorrow's shortfall.

## 1.43.7 — 2026-09-17

### Changed
- A link that names a date - the projected-shortfall notification's, and a
  tap on its push - now lands on that day: the daily dashboard scrolls it into
  view and lights it for a moment, instead of opening the right week scrolled
  to today.
- On the notifications page, the whole card opens what it is about when it
  has a link, not only the words in its text, and marks itself read on the
  way. The envelope and bin buttons keep their own jobs.

## 1.43.6 — 2026-09-17

### Fixed
- A new entry gets its permanent id the moment it is created. It used to be
  given a temporary negative id in Redis and its real one by the flush worker
  up to fifteen seconds later, so any page holding the temporary id was then
  holding an id that no longer existed - the cause behind 1.43.5's symptom.
  The row is now written to MySQL first for its id, as bank imports already
  did; Redis remains what is read and edited. 1.43.5's fallback stays as a
  safety net for any temporary id still in flight.

## 1.43.5 — 2026-09-17

### Fixed
- Deleting an entry added moments earlier could report success and remove
  nothing. The page holds the temporary id it was handed on adding; the flush
  worker then gives the row its real id; a delete arriving after that, still
  carrying the temporary id, matched nothing. Such a delete now falls back to
  the category and date the request also names.

## 1.43.4 — 2026-09-17

### Changed
- The daily bank pull says why it skipped a user who was due - the day already
  pulled, or nothing to pull for - instead of leaving the log empty. The night
  the pull moved from 06:00 to 23:50, the morning run had already claimed the
  date and the evening one skipped without a word, which read as a missed pull.

## 1.43.3 — 2026-09-17

### Fixed
- The notifications page showed a message's link as its source (`<a href=...`)
  instead of a link. A message is now rendered with exactly one kind of markup
  allowed - a link to a page inside the app - and everything else escaped,
  including the names people type into categories and bundles, which is why
  the page could not simply trust the whole message.

## 1.43.2 — 2026-09-17

### Fixed
- On the daily dashboard, an amount field could only be edited once per page
  load: the guard against double submits was set on the first edit and never
  cleared, so a second edit of the same field - including clearing it to
  delete the entry - sent nothing and said nothing. The guard now lifts on
  every way out.

## 1.43.1 — 2026-09-17

### Fixed
- The projected-shortfall notification was raised afresh on every
  recalculation - each entry saved, each bundle toggled - deleting the one
  standing and sending its email and push again: three of each in ten
  seconds, for one fact. It now stands while it names the same date, and is
  only replaced, and re-sent, when the first shortfall moves.
- A delivered push is logged (tag `PUSH`), so an empty log means nothing was
  attempted rather than leaving delivery and silence looking alike.

## 1.43.0 — 2026-09-17

### Added
- `GET /api/widget/trends`, for the iOS app's new Balance trend widget: the
  summary page's graphs - the balance, each credit account, savings - reduced
  to a point a month, in the page's order, so the widget can page through
  them. Read with a widget token like the day box.

### Fixed
- Push notifications never left the server: the APNs client needs HTTP/2,
  which `httpx` only speaks with the `h2` package, and that was never a
  declared requirement. The client failed to start, logged it once, and
  every push was dropped. `h2` is now installed with the rest.
- An allowance running out was emailed but never pushed to the phone. Every
  notification now goes through one push helper (`push_to_user`), so the
  push half cannot be forgotten by the next sender either. The same
  notification also ignored the per-type email switch for it; it reads the
  opt-out now.
- A tap on a push opens the page the notification is about, once the app
  carrying that change is installed; the server sends the link with the
  alert, as it already did.

### Documentation
- How to set up push notifications - the APNs key, the four `APNS_` settings,
  sandbox versus production - in the README, the generated `.env` and the
  Docker example.

## 1.42.9 — 2026-09-16

### Fixed
- The week and three-month dashboards failed to load on a bank-linked
  account since 1.42.7: the confirmation shown before clearing a period
  that straddles the last sync had an unescaped apostrophe in its text
  ("the bank's days"), which ended the page's script early with
  `Unexpected identifier 's'`. The daily view was not affected.

## 1.42.8 — 2026-09-16

### Fixed
- A bank transaction that was an entry the person had already recorded -
  a bill confirmed by hand on the 14th, posted by the bank on the 16th -
  was imported as a second entry, and consumed the category's next
  forecast for it: September's bill ate October's. The importer now looks
  first for such an entry (same account side, same amount to the cent,
  within five days, not a forecast, not itself from the bank) and takes it
  over: the entry moves to the bank's day, waits in the modal marked "an
  entry you recorded", and nothing new is written or depleted. Migration
  `add_bank_record_match.sql`.

## 1.42.7 — 2026-09-16

### Changed
- On a bank-linked account the locked days now run up to the **last sync**
  rather than up to yesterday: everything the bank has already reported is
  the bank's, and the days since the last pull - which it has not spoken
  for yet - stay yours to type into until it does. With the pull at ten to
  midnight that is the current day. Should the bank report a transaction
  dated later than the pull, that day is the bank's too. Before the first
  pull nothing is locked. The server refuses writes by the same rule, and
  the "last bank sync" marker on the dashboards sits on the last locked day.
  A week or month cell that straddles the sync keeps the bank's days and
  applies the edit or the delete to the rest - decided on the server, so a
  stale page cannot reach the bank's days either.

## 1.42.6 — 2026-09-16

### Added
- When a bank credit card is linked and a new Blankee card is created for
  it, the card can be named there and then - the field starts with the
  bank's name and shows only while "Create a new card" is chosen, with the
  card's terms beside it - interest rate, statement day, payment due day -
  so the card is complete from the start (SimpleFIN sends only the name and
  balance). Linking to an existing card keeps that card's own name and terms.
- A linked card can be edited on the Credit Accounts page like any other -
  name, interest rate, statement and due days - which it could not be
  before, so a card created from the bank was stuck at 0% with no dates.
  Only deleting stays behind the bank icon: unlink it in Settings first.

### Fixed
- Renaming a card renamed its "<name> payment" category only while the
  recurring payment was being switched on; a plain rename left the category
  - and every card's copy of it - under the old name. It follows now.

## 1.42.5 — 2026-09-16

### Changed
- The daily pull runs at ten to midnight in each person's own timezone
  instead of six in the morning. The day is over by then: what posted
  today comes in while it is still today, today's forecasts that nothing
  matched are moved on before the day closes, and the balances are
  compared as of yesterday. Anything the bank posts after midnight arrives
  with the next evening's pull. Sync now keeps two of the day's requests
  back for it.
- On a bank-linked account, every day before today belongs to the bank:
  the daily view offers no Income/Expense (or that card) to add there, the
  weekly and three-month grids show those cells read-only, and the server
  refuses an add, edit, delete or drag onto such a day - the feed fills
  those days in, and an entry typed there would be counted again when the
  bank posts it. This used to stop at the last synced transaction, which
  left the days since it open. Today and the future are unchanged: the
  forecasts are yours to plan. Accounts no feed covers are unchanged.

## 1.42.4 — 2026-09-16

### Fixed
- On a linked account, a forecast dated today that the morning pull found
  nothing for stayed where it was; only earlier ones moved to tomorrow. Now
  today's move too, so the day's remainder shows what the bank has reported,
  and a bill that posts later in the day is still matched to its forecast on
  the next pull.
- Changing a bank row's category put the forecast the guess had consumed
  back on tomorrow regardless of when it was due. A guess takes a category's
  next forecast wherever that sits, so a bill due next month came back
  asking for money next week. A restored forecast now returns to its own
  date when that is still ahead, and to tomorrow when it had come due.

## 1.42.3 — 2026-09-15

### Changed
- The balances are no longer matched to the bank a second time when the last
  bank row in the confirm modal is answered. The morning's match after the
  pull stands: nothing the modal does moves anything dated before today - a
  row keeps the bank's amount and date whichever category it goes to, and
  the forecasts handed back or consumed are dated tomorrow - so the second
  measurement found nothing, except an entry the person had typed for
  yesterday since the morning, which it then corrected away against the
  morning's stored figures. The typed-balance flow for accounts no feed
  covers is unchanged.
- In the bank rows' category list, the guess sits on top with an icon for
  where it came from - a robot for Claude, a brain for the merchant memory,
  a target for a forecast matched by amount - above the search matches. A
  category with a forecast the row would draw on shows the forecast the way
  the dashboard does: its date, what is left of it, and the spent/remaining
  bar underneath.

## 1.42.2 — 2026-09-15

### Fixed
- An installation updated from a release before the bank connection kept
  `BANK_PROVIDER=null` and `ENRICHMENT_PROVIDER=null`, and its Settings page
  said no bank provider was configured. The installer's step that switches
  those two defaults on ran only in the mode the updater stopped using when
  it stopped being root (1.38.0); the permissions helper runs it now. Lands
  with this update: the helper runs the installer from the tree it has just
  checked out. Until then, set the two keys to `simplefin` and `claude` in
  `.env` by hand and reload the application.

## 1.42.1 — 2026-09-15

### Fixed
- Uncategorized was on the list of categories offered to Claude, so a
  transaction none of the person's categories fitted came back as
  "Uncategorized, high confidence" and the confirm modal called it Claude's
  guess. It is no longer offered: such a row falls through to the other
  guesses and is shown as having none.
- The balance modal that opens the moment the last entry is confirmed showed
  the balance from before the answers, until the page was reloaded: it asked
  before the page's own recalculation had run, and read the stored figure
  before the flush had carried it to the database. Raising the balance now
  recalculates and flushes first, so the figure on the modal is the one the
  answers produced.

## 1.42.0 — 2026-09-14

The bank's transactions come in. 1.41.0 connected the bank; this release
reads it: every morning, and on demand, what posted to a linked checking
account or card becomes an entry in the budget, with a guessed category,
and the balances are matched to the bank's. The person confirms or corrects
each one in the same "Did these come through?" modal that asks about
forecasts - the numbers are right the moment the bank speaks, and the person
tidies afterwards rather than gating.

### Added
- **The daily pull.** At six in the morning in each person's own timezone,
  Blankee asks SimpleFIN for what posted since the last pull (re-asking the
  last week, in case a bank posts late) and brings it in. One request, once a
  day, claimed per person so that two server processes cannot pull twice. A
  **Sync now** button in the Bank Connection section runs the same pull by hand;
  it refuses within two of the day's ceiling so the morning pull keeps its
  request. Import starts at the moment an account was linked - nothing
  already inside the balance matched at link time is counted twice.
- **A guessed category, applied on arrival.** Each posted transaction
  becomes a real entry at once, marked for confirmation: in the category the
  merchant memory remembers, else the one Claude picks (when that is switched
  on), else the category of a forecast nearby with exactly this amount, else
  Uncategorized. A guess that names a forecast - a bill, a wage, a one-off -
  turns that forecast into the record at the bank's amount and date; a
  category guess writes a new entry and depletes the category's forecast the
  way a typed entry would. A card's incoming payment is recorded as a payment
  with nothing to ask.
- **The bank's rows in the confirm modal.** Above the forecasts: each row with
  its merchant, account and amount, the guessed category pre-selected, where
  the guess came from, and the other categories listed with the forecast each
  would consume. One button confirms. Changing the category puts back the
  forecast the guess had consumed - dated tomorrow, as "No" would have left
  it - and consumes the new category's. The choice is remembered for the
  merchant. One notification (and push) says how many rows wait; it goes when
  the last is answered.
- **Balances matched to the bank, twice a day.** After each pull and again
  when the last bank row is confirmed, the checking, savings and card
  balances are matched to the bank's figures as of yesterday - today's
  balance less anything posted today - with the same corrections a typed
  balance writes. The remainders are right without anyone typing a figure.
- **Claude sorts what the memory does not know.** Once per pull, the rows the
  merchant memory has no answer for go to Anthropic in one request: each
  row's description, amount and direction, with the names of the person's
  categories. A name not on the list is dropped, never invented. A failed
  request is shown in the AI Categorization section without un-verifying the key.
- **Pending transactions** are stored and watched, not imported: a
  transaction the bank still calls pending gets no entry until it posts.
  Posting under a new id replaces the pending row that matches it (same
  account, amount to the cent, date within a few days); one the bank stops
  reporting is withdrawn after three days.

### Changed
- **The bank connection and AI categorization live on the Settings page**, as
  two sections at its foot: Bank Connection (what the Bank Accounts page was -
  connect, choose accounts, Sync now, Disconnect, Replace the Setup Token) and
  AI Categorization (connect a key, test it, switch it on or off, remove it).
  The Bank Accounts menu entry and the profile page's AI section are gone;
  `/bank_accounts` redirects to the section, so an older notification's link
  still lands in the right place.
- **One reminder instead of two.** The fixed 20:00 "entries to confirm"
  notification is gone; the reminder on the cadence you choose - the old
  Balance reminder - is now *Entries to confirm*, and says what is waiting:
  entries to confirm, a balance to check, or both. Its cadence sits right
  under its row in the "Send an email for" list on the Settings page, and
  that row's switch is the reminder's switch.
- **The Settings page is tidier.** The two "Balance corrections" choices
  (Shortfall goes to / Extra goes to) sit at the foot of Settings, labelled
  and set off by a rule. The "Balance now" button is gone - the balance step
  opens by itself after the entries are confirmed, and from the nav while
  one is waiting. The Bank Connection and AI Categorization sections'
  content sits at the same inset as the rows above them.
- **Transaction dates are read in the person's own timezone.** The bank's
  posted time is an instant; a purchase at ten in the evening Pacific was
  landing on the next day.
- **Forecasts on a bank-fed table leave the evening prompt.** With a checking
  account linked, income and expense forecasts are matched by transactions as
  they post; a linked card's forecasts likewise. One nothing matched is moved
  to tomorrow on each pull, exactly as "No" moves it, until a transaction
  matches it or it is removed by hand. The evening prompt and its count still
  cover everything the bank does not answer for.
- **Savings-account transactions are not imported.** A transfer into savings
  is the checking side's expense already, and the savings balance is set
  from the bank feed on each pull.
- A balance correction now **adds to** the day's correction rather than
  replacing it, netted across the income and expense sides, so a second
  match in one day no longer undoes the first; and the totals are
  recalculated and stored before a balance is measured and again after the
  correction is written, so a figure is never compared against a stale
  remainder.
- The AI privacy note on the profile page says in full what is sent: the
  description, amount and direction of each imported transaction and the
  names of your own categories.

### Fixed
- The AI categorization switch turned itself off whenever the server
  restarted: it is a column on the user row, the user row is flushed with an
  explicit column list, and the column added in 1.41.0 was not on it - so the
  switch lived only in the cache until the cache was rebuilt from the
  database. It is flushed now.
- A payment towards a card, dragged to another day on the daily dashboard or
  moved to tomorrow by "not yet" in the confirm modal, moved only on the
  checking side: the card's own copy of the payment stayed on the old day,
  so the card's balance kept showing it there. The card's copy now moves,
  resizes and goes with the expense (drag, "not yet", a corrected amount,
  "skip"), and the card's balances are recalculated after each.
- Card payments were deleted and re-created in the database, with new ids,
  on every flush: the cache kept the temporary ids it gave them, so the
  flush's orphan check saw every real row as gone. The flush now hands the
  real ids back to the cache, as it does for the other entry tables, and the
  immediate per-user flush includes the payments table at all.
- The balance modal still showed a "Current account" row - with no figure -
  for a checking account a bank feed keeps current. The server had already
  stopped offering it; the page now leaves the row out, asks only for the
  accounts no feed covers, and does not open at all when the feed covers
  them all.

### Removed
- The old importer and its balance adjustments (`_sync_bank_transactions_for_user`,
  `_webhook_autobalance`, `/bank/auto-adjust-checking`), none of which had a
  caller since the previous vendor left; `/bank/confirm-all-transactions`
  (the modal answers rows one at a time). The widget's link and the dashboard
  tooltips no longer point at the pending-transactions page removed in 1.41.0.

### Notes
- Migration `add_bank_import.sql`: `custom_category_confidence` admits
  `memory` and `amount`; `linked_transactions.matched_pending_id` and
  `depleted_bucket`; the `bank_pulls` claim table. Backward-compatible.
- `redis_manager.py` is stored with LF line endings from here on (it was
  the one file git classed as binary, which turned every edit into a
  whole-file diff); `*.py` is declared text in `.gitattributes`.

## 1.41.0 — 2026-09-13

Bank connections are back, through **SimpleFIN Bridge**, and Claude arrives as
the categorisation helper. This release is the two **connection flows** - how
a person links their bank and sets up their key, guided step by step in the
setup wizard and on the bank and profile pages. Pulling transactions in,
categorising them and the daily refresh come in the next release; until then
a linked bank changes nothing in the budget itself.

### Added
- **Connect a bank with SimpleFIN.** SimpleFIN Bridge is a service each person
  signs up for themselves ($1.50 a month or $15 a year, paid to SimpleFIN):
  they link their banks there, create a Setup Token, and paste it into
  Blankee. The wizard's new step 3 and the Bank Accounts page walk through
  those three steps on one screen, validate the token as it is pasted, and
  then show the accounts. Because SimpleFIN does not say what kind of account
  each one is, the person tells Blankee - Checking, Savings, Credit card, or
  Don't import - with a guess pre-selected from the name. A credit card
  becomes a Blankee card automatically, or links to one that already exists.
- **AI categorization with Claude, on your own key.** The wizard's new step 4
  and a new section on the profile page explain how to get an Anthropic API
  key, store it encrypted, test it with one tiny call, and switch the
  feature on. It is off until switched on, and it cannot be switched on
  without a tested key and a linked bank account; disconnecting the last bank
  turns it off again while keeping the key. What is sent, when it is on, is
  stated on the page: the description and amount of imported transactions,
  nothing else.
- Bank Accounts page: connection cards with each account's type, the card it
  backs, a "Choose accounts again" step, Disconnect (with the reminder to also
  remove the app on the Bridge), a "Replace the Setup Token" fold-out, and a
  line showing how many of the day's SimpleFIN pulls are used. The reconnect
  notification's link highlights the connection it means.

### Changed
- **The setup wizard has nine steps**: Welcome, MFA, Bank connection, AI
  categorization, Categories, Name, Currency, Starting balance, Threshold.
  Skipping the bank step skips the AI step. Anyone mid-wizard restarts at
  Welcome, as with the last renumbering.
- Linked accounts carry the person's own classification (`account_subtype`),
  and the places that used to decide "checking or savings" from the account's
  name read that first.
- New installs get `BANK_PROVIDER=simplefin` and `ENRICHMENT_PROVIDER=claude`;
  an existing install that still has `null` in both is switched on its next
  update. Both providers do nothing for a person until that person connects.

### Fixed
- The provider profile row could never reach the database: the flush still
  wrote the old vendor's columns.

### Notes
- Migrations: `simplefin_credentials`, `user_ai_settings`,
  `users.ai_categorization`. Backward-compatible.
- No transactions are imported yet. Sync now is shown but disabled.

## 1.40.0 — 2026-09-13

### Security
- **Cross-site request forgery tokens.** Every request that changes something
  - a form post, a fetch, a jQuery ajax call - now has to carry a token that
  only a page this server rendered could know, on top of the `SameSite=Lax`
  cookie that already kept the session off cross-site posts. Pages get the
  token from one shared include; `fetch()` and jQuery add it themselves, so
  the application's two hundred call sites did not change; the ten plain
  forms carry it as a hidden field. A request without it is refused with a
  message to reload the page. Tokens do not expire on their own - a page left
  open overnight can still save - they end with the session.

### Notes
- The iOS widget-token and push-registration endpoints are exempt: they are
  called by the app's native code, which has the session but no page. They are
  the only exemptions, and each says why in the source.
- New dependency: Flask-WTF (with WTForms). The updater installs it.

## 1.39.0 — 2026-09-13

A hardening pass over the application itself, following the one over the
updater. Nothing here changes what the app does for a signed-in person; it
changes what a stranger, a guesser, or a second user can do to them.

### Security
- **Profile pictures are named by user, not by the uploaded file.** They all
  lived in one folder under the uploader's filename - and the page uploads
  every crop as `profile_picture.png`, so every user's picture was the same
  file, and any user could replace anyone's. Now `u<id>-<random>.<ext>`.
- **Sign-in is throttled.** Five failed attempts in a minute - counted per
  address and per account name, and the minute restarts with every failure -
  and the next attempt is refused with "Too many attempts". Successful
  sign-ins are never slowed. The same applies to the MFA code.
- **Security response headers.** Every response now carries
  `X-Frame-Options: SAMEORIGIN` (no framing by other sites),
  `X-Content-Type-Options: nosniff` and `Referrer-Policy`. Files Apache serves
  directly get `nosniff` from the vhost directives.
- **Errors no longer quote the exception.** Thirty-one JSON error responses
  returned `str(e)` - database errors naming tables and columns, filesystem
  errors naming paths. They now say something went wrong and log the detail.
- **A 10 MB request limit.** The only upload is a profile picture; anything
  larger is refused with a clear message, both by the page before it sends and
  by the server if it arrives anyway. The limit is shown under the upload
  buttons.
- **Names are escaped where they are rendered.** A notification's text, the
  ordinal-day filter, and eight places that built HTML from category or
  account names now escape them.
- **The health endpoints answer only from the machine itself.** They report
  connection-pool and Redis internals and exist for the container health
  check and an operator's curl. From anywhere else they are a 404. A dead
  placeholder route (`/fetch-latest-data`) is gone.
- **`python app.py` no longer starts the debugger on every interface.** That
  path is never used by Apache or gunicorn, but it bound to 0.0.0.0 with the
  Werkzeug debugger on, which executes code from the browser. It now binds
  to loopback with the debugger off unless `FLASK_DEBUG=1`.
- **The Docker container runs the app as an unprivileged user.** The image
  still starts as root - only to make the two volumes writable, because a
  volume created by an older image is root-owned - then drops to `blankee`
  for the migrations and the server.

### Changed
- The profile-picture dialog looks and behaves like the other modals: blurred
  backdrop, and a click outside it or Escape closes it.

### Notes
- Anything that polled `/health/redis` or `/health/db-pool` from another
  machine will get a 404 now; poll from the box, or through a check that runs
  on it.
- Cross-site request forgery tokens are the one item from the review still
  open; they touch every form and fetch call and get their own release.

## 1.38.2 — 2026-09-13

### Fixed
- **An update ran again every minute after it had finished.** Since 1.38.0 the
  updater runs as the `blankee` service user, which could read the request flag
  in `blankee.conf` but not write it back to 0 - the file was 640 - so the same
  request was picked up on every timer tick, each time fetching the repository
  and finding nothing to do. The file is now 660 (the updater is in its group
  and writes it in place, so the web user stays its owner). An installation in
  that loop heals itself: the next tick applies this release, the permissions
  step sets the mode, and the tick after that clears the flag.

## 1.38.1 — 2026-09-13

### Changed
- **The month, quarter and year pickers open a list that matches the header.**
  The options are now the same colour and size as the label above them, the
  list is as wide as its widest option instead of as narrow as the label (which
  clipped "2024" to "202" and grew a scrollbar), and it opens flush with the
  left edge of its own label with the option text inset by its padding. On
  every dashboard that has these pickers: weekly, 3-month, monthly and yearly.

## 1.38.0 — 2026-09-13

The second of the two releases that take root away from the self-updater.
1.37.0 created the `blankee` service user, re-owned the code to it and left the
updater running as root inside a sandbox; this release switches the updater
onto that user. From here on, root does exactly three things during an update -
re-apply ownership, refresh the units, refresh the Apache directives - each in
its own helper, each allowed to write one place.

### Security
- **The updater no longer runs as root.** `blankee-update.service` and the
  nightly `blankee-update-auto.service` run as `blankee`, with an empty
  capability set and only the code tree, the config directory, the request
  directory and the log directory writable. The database credentials stay
  root-only on disk; systemd hands the unit a private copy for the duration of
  the run (`LoadCredential=`). `systemd-analyze security` on the unit is now
  1.7, from 9.6 two releases ago. A compromised release, or a compromised
  updater, can no longer touch anything the service user does not own.

### Changed
- **The live error log is group-writable (660).** The updater appends its
  progress there so an update shows up in `/admin/logs`, and it can only do so
  through the www-data group now. This grants the web tier nothing new: its
  workers already hold a writable descriptor to that exact file - it is where
  their stderr goes. Rotated copies stay 640.

### Notes
- This release must be applied *after* 1.37.0 - it is, automatically, by
  1.37.0's updater. A machine still on 1.36.0 or earlier that is updated by
  hand with `install.sh --units-only` from this release still works: the
  installer creates the user before it writes a unit that runs as it.
- To run the updater by hand, `sudo -u blankee /opt/blankee/install/blankee_update.py --dry-run`.
  A root shell still works too, except that plain `git` in `/opt/blankee`
  will refuse the tree ("dubious ownership"); use `sudo -u blankee git …`.
- Rolling back past 1.37.0 is described in `docs/RELEASING.md` under "The
  updater's privileges".

## 1.37.0 — 2026-09-12

The first of two releases that take root away from the self-updater. This one
is applied by the old updater, still running as root, and leaves behind a
sandboxed root updater, a `blankee` service user that owns the code, and three
small root helpers. The next release moves the updater itself onto that user.
A machine that takes this release and never the next is strictly better off
than before and loses nothing.

### Security
- **The updater's signing key is looked up where root says, not where the web
  server says.** Whether a release's signature was checked, and against which
  key, used to depend on `UPDATE_VERIFY_SIGNERS` in `blankee.conf` - a file the
  web server owns. A compromised web process could blank that line (no check)
  or point it at a key of its own. The key's path now comes from the updater's
  own unit (`BLANKEE_SIGNERS`, default `/etc/blankee/allowed_signers`), the
  file must be root's and writable by root alone, and a symlink or a directory
  there is refused. `UPDATE_VERIFY_SIGNERS` is dead; setting it does nothing.
  An installation with no key pinned - one upgraded in place from before
  signing existed - is updated once unverified, says so, and is seeded the key
  by the same update, so it verifies from the next one on.
- **The updater runs in a sandbox.** `ProtectSystem=strict` with only the
  directories it writes made writable, an empty home, a private `/tmp`, the
  capability set cut to what the three system steps use, and the rest of
  systemd's Protect*/Restrict* family. `systemd-analyze security` on the unit
  went from 9.6 (UNSAFE) to 2.8; the three helpers score 2.1.
- **The administrator password reset opens only from a root-owned file.** The
  recovery page was gated on `RESET_ADMIN_PASSWORD` in `blankee.conf`, which the
  web server owns - so the route's promise that "only someone with access to
  the machine" could open it was not true. It is now read from
  `/etc/blankee/blankee.conf`, owned by root; the application records the value
  it consumed in its own file, so it can close the window after a reset and can
  never open one. The README's recovery steps are updated to match.

### Added
- **A `blankee` service user.** The installer creates it and re-owns the code
  tree, the virtualenv and the WSGI file to it. The web user still cannot write
  any of them, which was the point of root owning them; the updater now can,
  which is what lets the next release stop being root.
- **Three root helpers.** `permissions`, `units` and `apache` are the only
  things the updater does that need root. Each is now a oneshot unit started
  by a `.path` unit watching a request file in `/run/blankee-update`, under the
  same sandbox, allowed to write one place. A root updater does the work
  in-process as before; a non-root one asks.
- `install.sh --helper NAME`, what those units run.

### Changed
- **Unit files are written only when their content changes.** An update that
  touches no unit no longer rewrites five of them and reloads systemd.
- `install.sh --units-only` pins the signing key when none is pinned.
- The installer hands the updater the port the site answers on, read off the
  vhost it wrote, so a non-root updater need not read `.env` for it.

### Fixed
- **Updater lines reach `/admin/logs` again.** The updater was still appending
  to `/var/log/apache2/blankee_error.log`; the logs moved to `/var/log/blankee`
  in 1.4.0.

### Notes
- Rolling back past this release means re-owning the tree by hand; the
  commands are in `docs/RELEASING.md` under "The updater's privileges".
- An origin reached over SSH will not work from inside the sandbox (no
  `known_hosts` in an empty home). The installer sets an HTTPS origin.

## 1.36.0 — 2026-09-12

### Fixed
- **The back button no longer leaves a spinner over the page.** Clicking a link
  raises the loading overlay, so the page enters the browser's back/forward
  cache with it showing — and coming back restores the page exactly as it left,
  without re-running anything that would have taken it down. The overlay is now
  cleared when a page is restored from that cache.

### Removed
- **The Support page.** This also removes the FAQ, which lived on the same page,
  and the in-app form for contacting support.
- Two leftover debug lines that wrote to the browser console on the dashboards,
  and the counters that existed only to feed them.

## 1.35.0 — 2026-09-12

### Changed
- **Overspending an allowance no longer eats the weeks ahead.** A depleted
  bucket is deleted, and depletion then moved on to the next period's — so
  spending past this week's allowance quietly consumed next week's, and the
  week after that. Weeks in which nothing had been spent lost their budget.
  Spending now stops at the period it was made in, and everything past the
  allowance is recorded there as overspending, where you can see it. Variable
  income is protected the same way when more arrives than was expected.
- **An allowance can no longer be deferred.** An allowance is money you may
  spend on any day of its period, anchored to the period's last day, so
  "ask me tomorrow" carried it over the boundary into the next period — which
  already has an allowance of its own. Answering honestly that you had not
  spent this week's handed you next week at double. Those rows now offer only
  **Yes** and **Skip**: an allowance that goes unspent is simply gone. Bills,
  wages, variable income and one-off purchases are unaffected — they are
  single things with a date, and "not yet" is a real answer about them.
- **A category with no recurring plan is treated as a bill.** Entries typed by
  hand for a future date become forecast entries whatever category they are
  in, and with no recurring template behind them they were treated as
  allowances by default — whittled down over a period rather than settled in
  one go. One planned purchase is a bill in every way that matters.

### Fixed
- **Two unpaid bills deferred to the same day no longer lose one of them.**
  The second was deleted while the app reported it had been "merged in", so
  two months of rent became one and the other month left your forecast. Both
  now sit there as two separate rows, each confirmed, deferred or skipped on
  its own, each settling its own month. Anything deferred before this update
  is picked up correctly the first time you answer it.
- **A weekly bill or allowance could not record overspending at all.** The
  code that finds which period an entry belongs to read weekday names as
  numbers, so every weekly category raised an error that was silently
  swallowed.
- **Menus are easier to read.** The side menu and the profile dropdown go from
  13px to 15px.
- **The "jump to today" banner no longer sits on top of the menu.**

## 1.34.1 — 2026-09-12

### Fixed
- **A balance you have completed now stays completed.** Since 1.34.0 the
  prompt came back on the very next page you opened: completing a balance
  clears it, but simply arriving somewhere with nothing waiting to be
  confirmed raised a fresh one, so the icon never went away. Asking for a
  balance and showing one are now separate things — a page load only shows
  one that is already waiting, and a new one is raised only when the last
  entry to confirm is actually answered, or when your cadence comes round.
- **The balance icon goes the moment the balance lands**, rather than on the
  next thing that happened to refresh the nav.

## 1.34.0 — 2026-09-12

### Changed
- **Entries to confirm no longer wait for the evening.** A day's forecast
  entries appear the day they arrive rather than at 20:00, and the prompt
  opens once each visit for as long as any are outstanding. Put it aside and
  the count stays in the nav, one click away, until you come back.
- **The balance is asked for after the entries, not instead of them.** It used
  to come first, and balancing confirms whatever is outstanding on your
  behalf — so your entries were answered *for* you, silently, at the moment
  you were thinking about a bank balance. Answer them first and the balance
  prompt opens with nothing left to confirm.
- **Clearing the last entry now asks you to balance.** Having just said what
  did and did not happen, the bank's own figure is the next question. Your
  balance cadence is untouched by it: the cadence is the longest you are
  willing to go without being asked, not a limit on how often you may be.
- **"Not now" on the balance keeps it waiting.** It used to put the question
  away until the next date on your cadence, so a balance nobody had got round
  to could sit unreconciled with nothing on screen saying so. The icon now
  stays in the nav, beside where the entries count sits, until a balance is
  actually completed.

### Fixed
- **The confirm prompt no longer blinks as it opens.** Every dialog in the app
  plays a short grow-in animation, and an animation overrides a transform for
  as long as it runs — so this prompt, which grows out of the corner under its
  own steam, appeared at full size first, snapped to the corner when the
  shared animation ended, and only then grew. It now opens once, smoothly.
- **Nor as it closes.** A dialog being hidden is held open briefly to play a
  fade out, which for one that has already animated itself away is not a fade
  but a reappearance. Dialogs that see themselves out are now left alone.
- **Loaf: tapping a date on a touch device opens one calendar, not two.** The
  stylesheet hid the browser's own picker icon, but on a phone the whole field
  is the picker, so the system calendar opened on top of Loaf's. Typing a date
  is unaffected on a desktop, where that is worth keeping.
- **Opening the menu closes the profile dropdown, and the other way round.**
  Each one's button stops the click reaching the handler that would close the
  other, so both could be open at once.

## 1.33.1 — 2026-09-11

### Fixed
- **Saying a forecast entry is not going to happen now sticks.** Answering
  **No** to one of the evening's "did this happen?" prompts removed it from
  the screen, and it came back the next time the server restarted — every
  time, however many times you answered.

  The removal reached the cache but never the database. The entry tables are
  written back by replacing what the cache holds and deleting only what is
  explicitly named for deletion, and the answer was naming nothing — so the
  row survived, and the next time the cache was rebuilt from the database it
  was rebuilt with the entry still in it. The same applies to the case where
  moving one to tomorrow finds tomorrow already has it.

  Affects expenses, income and credit account expenses alike. An entry you
  already answered No to before this update is still in the database and will
  come back once more; answering it again after updating removes it for good.

## 1.33.0 — 2026-09-11

### Added
- **Loaf: weekdays your employer does not charge you for.** Some employers
  bill four days when you take Monday to Friday off, because one weekday never
  draws from your balance. Tick **Free** against that day in the shelf's
  working week and booking it costs nothing, while the day stays worked,
  stays counted, and — this is the part that matters — still counts as time
  you were away when the next accrual is pro-rated.

  It sits beside **Not in**, and the two are easy to confuse for good reason:
  both make a day free to book. They differ on one question, *were you at
  work?*, and that answer is exactly what an accrual is pro-rated by. Not in
  means never, for a compressed week the employer counts as a standard one, so
  a booking across it loses no hours and a public holiday landing on it costs
  nothing either. Free means yes, ordinarily — so a day inside leave you took
  IS an hour not worked, and a holiday on it costs an accrual like any other
  working day.

  Putting one on the other is quiet rather than obvious: the balance comes out
  right either way and only the accrual drifts, upward, by the hours of every
  such day you were actually away.

  Adds one nullable column to `loaf_shelves`. Every existing shelf gets NULL
  and keeps precisely the figures it shows today; nothing switches on until a
  day is named.

### Fixed
- **Loaf: ticking a day's checkboxes now settles the row.** Only the **Off**
  box re-ran the rules that keep a day's states consistent, so ticking **Not
  in** left the row able to hold two settings that contradict each other.

## 1.32.0 — 2026-09-11

### Added
- **Loaf: tell a shelf how many hours your employer counts in a pay period.**
  Payroll divides by one flat figure all year — 86.67 paid twice a month, 80
  paid fortnightly — where Loaf had been counting the real weekdays in each
  period, which is honest and is not what a payslip does: a semi-monthly
  period holds ten, eleven or twelve of them, so identical months accrued
  different amounts. Tick **"My employer counts the same hours in every pay
  period"** in the shelf's Advanced section and the figure appears, worked out
  from your week and cadence and ready to type over if your payslip disagrees.
  Left unticked, nothing changes.

### Fixed
- **Loaf: that setting could not be reached.** The field has been in the shelf
  form since shelves were split out of baskets, but it only appeared when the
  accrual basis was "per hour worked" — and the basis moved to the basket in
  the same change, leaving the check reading a control that is not on the
  form. It was never true, so the field never showed. One shelf can hold
  baskets on either basis, so the shelf is not the place that question can be
  answered at all; it is no longer asked there.
- **Loaf: a holiday on a day you are counted for but not at work no longer
  costs you an accrual.** On a week where some days count toward accrual
  without being worked, such a day is already not an hour worked — the
  schedule says so — and subtracting it again as a public holiday charged the
  same absence twice. Thanksgiving is the case that makes it concrete: it is
  always a Thursday, so a Thursday-off job lost it every year.

## 1.31.2 — 2026-09-10

### Fixed
- **Reordering categories on Manage Categories no longer springs back.** The
  page saved the group order and the category order at the same moment. Both
  saves read your whole category list and write the whole list back, so the
  group one worked from a copy taken before the other had finished and landed
  after it, restoring the order you had just dragged away from. Both saves
  reported success, which is why the row simply appeared not to move. They now
  run one after the other. The dashboards were already doing this; this page
  was missed.
- **A recurring category whose first entry falls today can be edited.** Adding
  one and then editing that first entry behaved differently each time: it span
  and failed, or it added a second entry for the day instead of editing the one
  there, or it edited but left the entry no longer holding the rest of the
  month's planned amount. One cause underneath all three — the new category and
  its entries were answered with temporary ids that were replaced moments later,
  so the page was holding ids that had stopped naming anything. The ids handed
  back are now the real ones. Applies to recurring expenses, income and credit
  account expenses alike.

## 1.31.1 — 2026-09-10

### Fixed
- **No accrual on the first day of your leave year.** If one of your pay dates
  falls on the day your leave year opens, an accrual was landing there for the
  period that *ended* that day — which ran entirely in the year before, a year
  Loaf has no record of, so it accrued as though every day of it had been
  worked. Introduced in 1.31.0 while making an annual grant land correctly;
  the grant still lands, and the phantom accrual does not.

  This takes effect when a basket is created. **A basket made before this
  update keeps the starting date it was given** — delete and re-add it to pick
  up the fix.
- **A day with no hours now says why.** Booking on a public holiday, on a day
  you are counted for but not at work, or on a day you simply do not work,
  gave you an hours box that refused everything and a browser message reading
  "Value must be 0." It now says which of the three it is.

## 1.31.0 — 2026-09-10

### Added
- **A shelf is the job; baskets are the pools of hours on it.** The working
  week, the days the office is shut, when pay lands and the hours your
  employer counts in a period all describe the *job* — and they used to sit on
  every basket separately. Two baskets only costed the same while you kept two
  copies of the week identical by hand, and nothing checked.

  Manage Baskets is now **Manage Shelves**: each shelf is a row with its
  baskets nested underneath, and the plus in a shelf's row adds a basket to
  that shelf. A basket you do not name is called after the shelf — "Acme Corp
  PTO".

  **Your existing baskets each become their own shelf**, carrying the schedule
  they already had, so nothing about them changes. Put two on one shelf when
  you want them to share a week.

- **One calendar for every pool on a job.** The month view switches *shelves*
  now, and draws every basket on the one grid with a coloured dot per pool.
  A chip above it shows what each holds; clicking a chip moves which balance
  the days count down, without changing what is drawn.

- **A day can be split between pools.** Take a morning as paid leave and the
  afternoon unpaid — switch chip, click the day, book it. The total is capped
  at the hours that day actually holds, counted across the whole shelf, so you
  cannot take more off a day than was ever going to be worked. Another job's
  day off does not count against it.

### Fixed
- **A basket that is granted rather than accrued now covers its year.** It
  kept the day you created it as its starting date, so its whole year sat
  outside the forecast: a day booked in it changed no balance while the
  calendar still showed the booking. As part of the same fix, **an accruing
  basket with an annual grant has been quietly missing that grant** — the
  replay began on the first day of the leave year and the grant lands *on*
  that day, one moment before the window opened.
- **Hours taken now show on days before a basket's starting date.** The
  calendar marked the day and reported nothing on it. The balance still does
  not move there, and should not: a starting balance is what was left after
  everything before it, so counting those hours again would take them twice.
- The Add Shelf button on the month view threw instead of opening the form.
- A booked day was marked with a line that landed in the gap *between* two
  days rather than on either of them.

## 1.30.0 — 2026-09-10

### Added
- **Book several days off from one calendar.** Choosing Multiple days used to
  mean typing two dates into two boxes and holding the shape of the week in
  your head. Clicking either date field now drops a calendar under it: click
  the first day, click the last, and the run between them fills in.

  **Two months are on show, side by side.** A week off that runs over the turn
  of a month was the case a single month made worst — you picked the start,
  stepped forward, and picked the end with nothing left to compare it to. The
  arrows move both months together.

  **Either end can be dragged** once a range is picked, and a press-and-drag
  across empty days sweeps a new one out from scratch, backwards or forwards.
  A tick in the corner puts the calendar away; the two date fields stay, so
  typing a date and tabbing past it still works exactly as before.

### Fixed
- **The calendar no longer blinks shut the first time you open it.** Opening it
  scrolled the form to bring the whole panel into view, and that happened
  between pressing the mouse down and letting it up — so the two landed on
  different elements, the browser reported the click against their common
  parent, and the handler that closes on a click outside took it for one. It
  only ever happened once, because by the second attempt the form had already
  scrolled and nothing moved.

## 1.29.0 — 2026-09-10

### Added
- **A basket that accrues per hour worked can be told the hours its employer
  counts in a pay period.** Loaf has been working that out by counting the
  weekdays, which is honest and is not what payroll does — a semi-monthly
  period holds ten, eleven or twelve of them, so the figure swings between 80
  and 96 where an employer applies one flat number all year.

  Checked against a real payslip, taking 24 hours off should accrue 4.81.
  Counting the weekdays gave 4.66; the flat figure gives 4.81.

  **Loaf works it out for you** — weekly hours times 52, divided by the pay
  periods in a year. Paid twice a month on a 40-hour week that is 86.67;
  fortnightly, 80. It appears in Advanced once the accrual is set to per hour
  worked, already filled in, and you can change it.

  Only the divisor changes: time off is still counted from the calendar.
  Baskets that already exist keep counting weekdays until you set one.

## 1.28.2 — 2026-09-10

### Fixed
- **Clicking the "pay lands every" box no longer stretches it** across the
  whole form. Selecting the contents of a number field means briefly treating
  it as text, and the rule that gave that box its narrow width only applied
  while it was a number.

## 1.28.1 — 2026-09-10

### Changed
- **Clicking a field in the basket form selects what is already in it**, so a
  figure can be replaced by typing rather than swept over first. Click a
  second time to put the caret somewhere instead.

## 1.28.0 — 2026-09-10

### Added
- **A basket can say whether time off reduces what you accrue next**, and the
  answer most employers give is now the default. Loaf has only ever accrued
  one way — a rate pro-rated by the hours you actually worked, so any absence
  shrank the next accrual. That is a real policy and a common one for hourly
  staff, but most salaried people accrue the same figure every pay period
  whatever they did. Loaf was quietly wrong for them, and wrong in the
  direction that under-credits, so a forecast looked merely pessimistic
  rather than broken and drifted further the more leave you took.

  **Existing baskets keep the behaviour they have.** The new default applies
  to baskets made from now on; nothing you are already looking at changes.

- **Public holidays.** Tell a basket which ones the office closes for, from a
  list of fifteen, and Loaf works out when each falls — including the shift
  when a fixed one lands on a weekend. Booking time off on a holiday costs
  nothing, because there is nothing to book, and where a basket accrues per
  hour worked a holiday reduces the accrual, since a paid holiday is not an
  hour worked.

- **Holidays Loaf has never heard of.** A company day, a religious observance
  on a fixed date, anything outside the list — give it a name and a date and
  it behaves like the rest. Annual, and never moved off a weekend: that rule
  is real for the federal holidays and applying it to yours would hand you a
  day your employer never gave.

### Changed
- **The basket form fills itself in a section at a time.** Finish one and it
  closes and opens the next, rather than presenting everything at once. A
  section hands over when it has what it needs and you have moved on from it
  — never while you are still typing in it, and never twice.

- **Advanced options** hides the four settings most people never touch: when
  the leave year starts, what happens to unused hours, whether time off
  reduces your accrual, and the low-balance warning. It opens itself when a
  basket has something unusual in there, so one never looks ordinary until
  you go hunting.

## 1.27.1 — 2026-09-10

### Fixed
- **Hours you add by hand now show on the calendar.** They moved the balance,
  as they should, but the day they landed on showed nothing — the accrual line
  counted what was earned on a pay date and granted at the year turn, and
  quietly left out hours handed over. All three now appear on that line.

## 1.27.0 — 2026-09-09

### Added
- **A basket started part-way through the year fills in the year behind it.**
  Adopting Loaf in September used to leave everything before today blank — no
  accruals on the calendar, and no way to enter last spring's holiday without
  the balance coming out wrong.

  A new basket is now dated back to the start of its leave year, so every pay
  date since lands on its own, and one entry accounts for the leave taken
  before Loaf was keeping track. The balance today is still exactly the figure
  you typed. Loaf says what it did, and what it assumed.

  That entry is yours to do as you like with. Split it into your real days off
  and delete it, or leave it exactly where it is — both work. What it will not
  do is shrink on its own as you add real days beside it, so trim it as you go
  or the two will both come off.

  If your hours come to **more** than the accruals can account for, Loaf fills
  in nothing and says so, rather than inventing the difference — it usually
  means the accrual figure, the pay dates or the leave-year start is not what
  you think.

- **Hours taken before Loaf was tracking** are a third kind of entry, on the
  booking form beside taking time off and adding hours. They come off the
  balance but are not counted against what you accrue next, because the days
  they happened on are exactly what is not known.

### Fixed
- **Pay dates between your stated balance and your next pay date now accrue.**
  If you told Loaf what you had at some earlier date, every pay date in
  between was silently skipped and nothing accrued until the next one. This is
  what made the year behind a basket impossible to fill in.

  **Balances may go up** for a basket whose starting date is more than one pay
  period before its next pay date. Nothing needs re-entering.

- **Editing an entry that has no times** — hours added, or hours taken before
  Loaf — was refused for not having any.

## 1.26.1 — 2026-09-09

### Fixed
- **Loaf's first pay date now accrues.** Every forecast quietly skipped its
  first accrual and started on the second one, because the date you give as
  the next pay date was being treated as the start of a period rather than the
  end of one — leaving it with no period behind it to measure, and so nothing
  to earn.

  This was harmless while that field meant the *first* pay date, one already
  paid and rightly skipped. It became a bug in 1.25.0, when the field became
  the *next* pay date and so a date that must be paid.

  **Balances will go up** by one accrual for any basket whose next pay date
  has not yet passed. Nothing needs re-entering; the forecast is replayed from
  scratch every time it is drawn, so simply opening Loaf shows the corrected
  figures.

  Baskets whose pay date is already behind them are unaffected — a pay date is
  only counted when it falls after the day you stated your balance, which was
  already true and is right either way.

- **The pay period is now measured properly for a semi-monthly cadence.** A
  basket paid on the 1st and the 15th had its first period measured back a
  whole month rather than to the previous pay date, so time off inside that
  period pro-rated the accrual by roughly half what it should have.

## 1.26.0 — 2026-09-08

### Added
- **Hours can be added, not only spent.** A Loaf entry now says which way it
  moves the balance: taking time off, or hours arriving — a manager's grant, a
  payroll correction, anything outside the basket's own accrual and grant
  rules. Before this the only way to record one was to edit the hours you have
  now, which re-dated the whole forecast and lost the reason for the change.

  Hours added are deliberately **not** treated as time away from work. They go
  on the balance without touching what you accrue next, because being handed
  hours is not the same as being at work — counting them as absence would
  shrink the very accrual they were meant to top up.

- **A basket can be told which weekdays you are not actually there**, for a
  compressed week that an employer accrues as a standard one — four ten-hour
  days counted as five eights, say. Those days still count toward accrual,
  exactly as the employer counts them, but cost nothing to book and show as
  days off. Without it, either the forecast is measured against the wrong week
  or every multi-day booking spends a day you were never going to work.

  It is off the form by default, since it is for one shape of schedule and
  would be noise on everyone else's. `loafBasketModal.countedWeek()` in the
  browser console reveals the column.

### Changed
- **A day you do not work now refuses time off.** Typing a figure used to
  force a booking onto any day at all, including weekends. It no longer does,
  on booking, editing or Test Time Off. The hours box is also capped at what
  that day is actually worth.

- **The Planned / Taken / Cancelled dropdown is gone** from the booking form.
  Only Cancelled ever changed a number, and deleting the booking says that
  more plainly. The field that replaced it chooses whether hours are being
  taken or added.

## 1.25.2 — 2026-09-07

### Fixed
- **Clicking away from the profile menu now only closes it.** The dimmed
  backdrop behind the menu was not catching clicks, so a click meant to dismiss
  it reached the page underneath and acted on it as well — dismissing the menu
  over a calendar could open that day's entry at the same time.

- **"Today" no longer shows through the dimmed page** on the month view and on
  Loaf's month view, where it was painting over the profile menu's backdrop
  instead of behind it.

## 1.25.1 — 2026-09-07

### Fixed
- **Editing a Loaf basket no longer clears a maximum balance.** The basket form
  does not ask for one — how fast a basket fills is already the accrual — but
  baskets can still carry a cap, and the forecast still stops accruing at it.
  Saving any other change was wiping that figure, which quietly raised every
  balance from that day on. A save that does not mention the cap now leaves it
  alone.

  Worth knowing what a cap is for, since nothing in the form explains it: an
  accrual rate says how fast hours arrive, not when they stop. Those are the
  same thing only when unused hours are lost at the year turn. Where hours
  carry over in full, "you may bank at most 240" is a separate rule, and it is
  the one that makes taking time off cost less than the hours booked — at the
  cap you are forfeiting accrual, and time off makes room for it.

## 1.25.0 — 2026-09-07

### Added
- **Loaf, a time off planner, is the first app to run alongside Blankee.**
  Switch it on in the admin console and it appears under Other Apps in the
  profile menu. It keeps paid and unpaid leave in **baskets** — a pool of hours
  with a working week to measure time off against — and forecasts what will be
  left the way Blankee forecasts money.

- **A basket knows how it fills and when the year turns.** Hours can accrue
  each pay period, be granted in a lump at the start of the year, or both. It
  can warn you below a level you choose, or only once it goes negative, and
  carry over in full, up to a cap, or not at all. The year does not have to
  start in January.

- **Time off is booked a single day at a time, or as a range.** A single day
  asks only for the hours, already filled in with what your working week says
  that day is worth — so a four-hour Friday costs four hours and not eight. A
  range takes whole days, or the overlap with your hours if you give times.
  Either way you can set the figure yourself, and editing your working week
  later leaves those bookings alone.

- **A month view showing what was worked, what was taken, what accrued and what
  is left**, on any day of any month, for one basket at a time. Days you do not
  work are marked as such, and the day the balance would run out is called out.

- **A summary page with a chart per basket**, and a **Test Time Off** button
  that tries a booking without saving it.

### Notes
- **Taking time off changes what you go on to accrue, in both directions.**
  Accrual follows the hours you actually work, so a week off shrinks the next
  one — including in your other baskets, since an hour not worked is an hour
  not worked whichever pool it came from. Loaf works that through rather than
  estimating, which is why Test Time Off can report more hours gone than the
  ones you booked.

- Loaf is off until an administrator switches it on, and nothing about Blankee
  changes when it is off.

## 1.24.1 — 2026-09-06

### Fixed
- **Collapsing a group or a credit account animates on a phone too.** On a
  narrow screen the category names simply appeared and disappeared while the
  amounts beside them slid — the two halves of the same row behaving
  differently. Both now open and close together, at either width.
- **A category name no longer starts at the top of its row and drops to the
  middle** as the row finishes opening. Most noticeable on a phone, where a
  long name wraps and the row is twice as tall as the text in it.

## 1.24.0 — 2026-09-06

### Added
- **Dialogs open and close with an animation.** Every overlay in the app now
  grows out of whatever you clicked to open it, and shrinks back the same way
  instead of vanishing. The profile menu does the same, opening by growing
  taller so its rows are simply revealed rather than stretched.

- **Collapsing a category group or a credit account animates.** The table
  shrinks and grows rather than the rows blinking in and out, and the
  current-week outline moves along with it instead of jumping once the rows
  have settled.

- **Only one menu section stays open at a time.** Opening Dashboards closes
  Manage Recurring and the other way round, so the menu never grows past what a
  short screen can show. Clicking the panel's background closes whichever is
  open.

### Changed
- **An open sub-list in the menu reads as a block**, a shade above the panel
  behind it, rather than being the same colour as its background.
- **The profile menu dims and blurs the page** while it is open, the way a
  dialog does.

### Fixed
- **Expanding a credit account brings back only the rows it hid**, rather than
  also revealing a group inside it that was collapsed, or rows that belong to
  edit mode.
- **Anyone who has asked their system for less motion gets none of the above.**

## 1.23.0 — 2026-09-06

### Changed
- **Everything you manage now opens from a menu button on the left.** Manage
  Categories, Manage Recurring, Credit Accounts, Bundles, Settings and Bank
  Accounts have moved out of the profile dropdown and into a panel that slides
  in from the left of the screen. The dropdown keeps what it was always for:
  your profile, the admin console, and Log out.

  The panel also carries a **Dashboards** list — every view in one place, so
  they are reachable from the pages that do not show the view switcher.

- **The Recurring Summary is now the Summary View**, and sits at the top of the
  Dashboards list rather than the bottom. The name is the only thing that
  changed; it is the same page.

- **The version moved up beside the wordmark**, and the footer moved down into
  the bottom of the menu with it. Sign-in and password pages have no menu, so
  they keep their footer at the foot of the page as before.

- **The top bar and the calendar bar now line up with the tables below them.**
  The icons at each end sit on the same edge as the table rather than a few
  pixels inside it, which was noticeable once there was a menu button at the
  left end of the row to compare against.

### Fixed
- **The logo on the sign-in, register and password pages is properly centred.**
  It had been sitting five pixels right of centre, from a padding the top bar
  applied to one side only.

## 1.22.1 — 2026-09-06

### Fixed
- **Recording a card payment now updates that card's interest charges on
  screen.** Entering, editing or removing an entry in a card's payment
  category moves the balance for the rest of the forecast, and every projected
  interest charge with it — but on the monthly and three-month views those
  charges kept showing their old figures until the page was reloaded. Doing the
  same thing on the card itself always updated, which made the payment side
  look broken rather than merely slow. The daily view was never affected.

## 1.22.0 — 2026-09-05

### Added
- **A card added part-way through its billing cycle is billed on the debt it
  already had.** A credit card does not start existing when you add it to
  Blankee — it was already open, and already owed whatever you entered as its
  starting balance. Until now the days before you added it counted as a zero
  balance when the first month's interest was worked out, which pulled that
  charge down towards nothing: a card added on the 19th of a cycle closing on
  the 20th was billed on one day of debt instead of a month of it. Those days
  now carry the starting balance.

  Your dashboard still shows no history before the day you added the card,
  because there wasn't any. Only the interest calculation assumes the card was
  already there, and only for the cycle you joined in — no charges appear in
  the months before it.

- **Interest charges update on screen as soon as something changes them.**
  Adding or removing an entry on a card moves every projected charge after it.
  Those figures are worked out by Blankee rather than typed by you, so the page
  had no way to hear about it and the old numbers sat there until a reload.

### Fixed
- **Recalculating a card no longer deletes interest charges it never looked
  at.** Adding an entry to a credit account and removing it again emptied that
  card's interest charges for the period and every period before it. A
  recalculation usually starts from a recent date, and everything earlier was
  being treated as no longer applying.
- **A recalculation that starts part-way through no longer runs low.** The
  first statement it reached had no complete cycle behind it, so that charge
  came out as nothing and every balance after it was short by that amount,
  compounding. It now looks back far enough to bill that statement properly.
- **A restated interest charge keeps its place in the evening prompt.** If its
  underlying record had gone missing the charge stayed on the card but could
  never be confirmed.

## 1.21.0 — 2026-09-05

### Added
- **Blankee can forecast the interest on a credit card.** Until now every card
  was projected as though it were interest-free, which understates the balance
  by a compounding amount over a year-long forecast — the interest rate was
  collected when you added the card and then never used for anything.

  Edit a card and give it two more things off your statement: the day the
  statement closes and the day the payment is due. Blankee then works out each
  month's charge from the balance it expects you to carry, posts it on the
  statement date, and asks you to confirm it — so when the real statement
  arrives you replace the forecast with the actual figure.

  It uses the average daily balance, the way card issuers do, so a purchase
  made late in the cycle costs less than the same purchase made early. And it
  only charges interest when the previous statement went unpaid past its due
  date, worked out from your recorded card payments.

  **Nothing changes until you fill those two days in.** Every existing card
  keeps exactly the projection it has today.

  It uses your purchase rate only — not cash advances, balance transfers, or a
  promotional 0% period. On a promotional rate, set the rate to 0 until it
  ends.

  One thing to watch: if you pay a card in full but have not recorded those
  payments in Blankee, it will forecast interest every month. Recording the
  payments is what tells it otherwise.

### Fixed
- **Editing a credit account no longer cancels its recurring payment.** Any
  edit — even just renaming the card — was being read as "switch the recurring
  payment off", which deleted its future entries.
- **Editing a credit account now recalculates that card**, rather than leaving
  the change invisible until something unrelated touched it.
- **Interest rates keep all three decimals.** The form has always accepted them
  while the database kept two, so 19.995 was stored as 20.00.

## 1.20.1 — 2026-09-05

### Fixed
- **Every Upcoming Bills row now has the same two-part shape.** A category with
  no earlier occurrence used to spread across the whole row instead, which put
  the one coming up on the left while every other row had it on the right.
- **The bars and amounts no longer touch the top and bottom of their row.**

## 1.20.0 — 2026-09-05

### Changed
- **Expense Buckets is now Upcoming Bills, and it is one list.** Your budget's
  bills and every credit card's used to be separate sections — one for the
  budget and another inside each account — so answering "what is due next" meant
  reading three places. They are now a single list in due order, wherever the
  money comes from. Rows tinted orange come out of your budget; plain rows come
  off a card and carry that card's name.
- **The graphs sit above it**, in the order you think about the money: checking,
  then each credit account, then savings.
- **Spent and remaining sit at opposite ends of their column**, rather than
  bunched in the middle.

## 1.19.0 — 2026-09-03

### Added
- **Choose where a balance correction goes.** Balancing writes the difference
  between Blankee and your real balance as one entry, and that entry has always
  gone to Uncategorized. Settings now lets you send it somewhere you will
  actually see it. There are two choices, because a correction is income when
  your bank holds more than expected and an expense when it holds less: where a
  shortfall goes, and where extra goes. Leave either alone to keep Uncategorized.
- **The recurring pages are ordered like Manage Categories**, with collapsible
  groups. A category now sits in the same place on both screens, and a long list
  can be folded down to the groups you are working on. What you collapse is
  remembered.

### Fixed
- **A balance correction now counts against the category it lands in.** If it
  goes to a category with money set aside, that money is drawn down, exactly as
  it would be if you had recorded the spending yourself — so the correction and
  the forecast it belongs to are not counted twice. This could not arise while
  corrections always went to Uncategorized.
- **The message after balancing names the category it used**, rather than always
  saying Uncategorized.
- **Collapsing a group animates**, on the recurring pages and on both
  dashboards, instead of rows disappearing in one step.

## 1.18.1 — 2026-09-03

### Fixed
- **The Bundles icon appears in the menu again.** It was asking for a style of
  the icon that only exists in the paid Font Awesome set, and the menu forces
  its icons to a weight this particular icon has no drawing for — so it came out
  as nothing at all.
- **The arrow on scheduled raise and price-change rows is no longer an empty
  box** on installations without a Font Awesome Pro licence. It has been blank
  there since 1.16.0.

## 1.18.0 — 2026-09-03

### Added
- **Bundles.** A Bundle is a named list of one-off spends you are planning
  together — a trip, a renovation, a move. Each item has an amount, a date and
  the account it comes out of, and switching the Bundle on puts all of them into
  your forecast. It is back on the menu under Manage.
- **Bundle items are proper planned spending now.** An item that has not
  happened yet shows as money set aside, and on the day it is due Blankee asks
  whether it happened — so recording the real purchase replaces the plan instead
  of counting beside it. Before this, the plan and the purchase both counted and
  the day was double-charged.
- **Bundles can be renamed.** The name used to be fixed at creation. Renaming
  one now renames its category and its card categories with it.

### Fixed
- **Editing a Bundle item's date no longer leaves the money on both dates.**
- **Deleting a Bundle item now removes only its own share.** Where several items
  fell on one date, deleting any but the first left its amount behind.
- **A Bundle whose dates have all passed stays visible** until you have said what
  happened. It used to hide itself, and hidden categories are left out of the
  add-entry lists — so you could not pick the category you needed to record the
  purchase.
- **Two Bundles with the same name no longer share one category on a card**, and
  renaming or deleting an ordinary category that happens to share a Bundle's name
  no longer drags the Bundle's categories along with it.
- **A Bundle's categories now appear on every card**, including cards added after
  the Bundle was switched on.
- **Deleting a credit account no longer touches other people's Bundle items.** The
  same for the flush worker's delete path.
- **Editing a Bundle item's amount keeps the pence.** The inline editor was
  dropping everything after the decimal point.
- **Switching a Bundle off no longer deletes an entry settled earlier the same
  day**, and no longer briefly loses its categories to the background writer.
- **Bundle activity refreshes the balance trend**, rather than waiting for an
  unrelated edit to do it.

### Changed
- **"Buds" are called Bundles**, including in the database. `buds` and `bud_items`
  become `bundles` and `bundle_items`, and the columns that named them follow.

  **This release changes table names, so plan for a short interruption.** An
  update applies the code, then the migrations, then reloads. Between the
  migration and the reload the outgoing process is querying tables that no longer
  answer to the names it knows, and requests in that window can fail. The rename
  is deliberately the last migration to run so the window is as short as possible.
  Nothing is lost — it ends when the reload completes.
- The Bundle icon is stacked boxes rather than a seedling.

## 1.17.0 — 2026-09-03

### Added
- **A search box on the recurring income, expense and credit expense pages**, the
  same one the dashboards have. It filters as you type, and the credit expense
  page gets one per account. Searching a category keeps its scheduled raises and
  price changes with it, rather than dropping them out of the result - those rows
  show the date they take over instead of the name, and are matched on the
  category they belong to.

### Changed
- **The cadence legend and the search sit on one line above the table**, the
  legend on its left edge and the search on its right. The legend was centred on
  a line of its own.

## 1.16.1 — 2026-09-03

### Fixed
- **Reordering categories now scrolls smoothly.** Dragging a category to the edge
  of the window used to jerk the page along in steps, stop entirely if you held
  still, and leave the row you were dragging lagging behind the cursor. It now
  drifts - slowly near the edge of the zone, faster the closer you get - and
  keeps going while you hold the row where it is.
- **A second scrollbar appeared while dragging, and the two fought over the
  page.** The dragged row is attached to the page body, and pushing it past the
  bottom made the body scrollable in its own right.
- **Turning on category editing knocked the names out of line with their
  amounts.** The two are separate tables side by side, and the drag handles
  edit mode adds made each row a fraction of a pixel taller - invisible on one
  row, a third of a row out twenty rows down.
- **The footer floated in the middle of short pages.** It now sits at the bottom,
  with the page ending where it does.
- The schedule-a-raise and price-change buttons had no hover, unlike the edit
  button beside them.

## 1.16.0 — 2026-09-03

### Added
- **You can schedule a change to a recurring entry, and nothing moves until the
  date you give it.** A raise on an income, a price change on an expense or a
  credit-account expense: pick the date it takes effect, set the new amount - and
  the cadence and end date too, if those are changing - and everything before
  that date stays exactly as it is. As many as you like on the same category.

  The table shows them as extra rows, indented under the original with the date
  each one takes over, so a category reads as one entry with a history rather
  than as several that happen to share a name. Removing one puts the previous
  amount back over the period it covered.

- **Test a Raise**, beside Test a Purchase and Test a Bill on the summary page.
  Pick one of your recurring incomes, change what is changing, and see the
  forecast with that in place of what is there now - a replacement rather than an
  addition, so the graph shows what a raise, a cut or a new payday actually does
  to your balance. Nothing is saved.

### Fixed
- **Dates outside the current year now show the year.** A bare "Jan 10" in a list
  of this year's dates reads as ten months ago rather than four months away. This
  affected the recurring tables and, more often, the buffer card - the lowest
  point in a year-long forecast is routinely next year.
- **Recurring expense buckets are ordered by when they come due**, soonest first.
  They were in whatever order the categories arrived in, so the thing due this
  week could be anywhere in the list.
- **The action buttons on the recurring tables no longer sit outside their row.**
  With three of them the third dropped onto a line of its own on a wide screen,
  and on a phone they escaped the row entirely - one above it and one hanging
  into the row below.

## 1.15.0 — 2026-09-02

### Added
- **Test a Purchase and Test a Bill now answer with a projected balance graph.**
  Two lines: your balance as it stands, and the same months with the purchase or
  bill applied - so the gap between them is what the thing you are testing
  actually costs you. Every stretch below zero is shaded, the worst point is
  named on the graph itself, and the line turns orange only where it is genuinely
  below $0. It opens over the form, so closing it puts your numbers back in front
  of you to adjust and ask again. It scrolls and drags sideways like the Balance
  Trend graph, and the written findings are still underneath it.

  Each point is that month's *lowest* day rather than its last, so a bill that
  takes you under for two days mid-month still shows up. Hovering a point says
  which day that was.

### Fixed
- **Both tests described only the first stretch below zero, and stopped there.**
  If your balance dipped, recovered, and then dipped again deeper later, the
  answer read "back above on <date>" as though that were the end of it, with the
  deeper figure sitting underneath as the lowest projected balance - two lines
  that looked like a contradiction, and the reassuring one leading. Every stretch
  is now listed, with its own dates and its own low point.

## 1.14.2 — 2026-09-02

### Fixed
- **On a phone, a dialog taller than the screen either ran off both edges with
  its heading out of reach, or scrolled the page behind it instead of itself.**
  The add recurring income and expense forms had always been right - capped at
  the height of the screen, with their own scrollbar - but every other dialog in
  the application had been written separately over time and had drifted. They now
  all behave the way those two forms do: never taller than the screen, and
  scrolling their own contents when there is more than fits.
- **Dialogs were sized in `vh`, which on a phone counts the space behind the
  browser's own toolbar.** A dialog sized that way is taller than the screen it
  is on, so its bottom - usually the confirm button - sat underneath the toolbar.
- **Three overlays could not be scrolled at all:** the profile picture upload,
  the Test a Purchase and Test a Bill dialogs, and the bud entry prompt. Anything
  that did not fit was simply unreachable.
- Several dialogs opened a third of the way down a wide screen and barely moved
  on a narrow one, from a percentage margin that measures against width rather
  than height.

## 1.14.1 — 2026-09-01

### Fixed
- **The update screen finished before the new version was actually being served,
  so the page still showed the old one until you refreshed it by hand.** It was
  watching for the new code to arrive on disk, which happens the moment the files
  are swapped - a few seconds before the application restarts and begins using
  them. It now waits for the running application to report the new version, which
  it can only do once it has genuinely restarted.

## 1.14.0 — 2026-09-01

### Changed
- **The buffer card now shows your two low points instead of two balances.** What
  it reported was the balance today and the balance the day before payday. Neither
  answers the question the card exists for, which is whether you get there without
  going under - a comfortable figure at both ends can still hide a bad week in the
  middle.

  It now names the lowest your balance is projected to reach before your next
  payday, and the lowest across the whole forecast, each with the date it falls
  on. The payday lines stay, because "until payday" needs them.

  The first figure stops the day before payday: payday is what lifts you out, so
  counting it would report the recovery rather than the dip.

- The View Details button has been removed from the card.

### Fixed
- The Test a Bill icon was one that only exists in the paid Font Awesome set, so
  on a standard installation it rendered as nothing at all. Both test buttons now
  use icons that ship with the free set - a vial for a single purchase, vials for
  something that repeats.

## 1.13.1 — 2026-09-01

### Changed
- **Updating now saves everyone's pending changes to the database first.** Recent
  work lives in the fast store for a few seconds before it is written down, and
  an update is a poor moment to be holding any of it: a release may change the
  shape of the database, and if an update goes badly and the machine is put back
  as it was, whatever had not been written is the part nobody can reconstruct.

  It runs before any code changes, so the version doing the saving is the version
  that made the changes. Anything it cannot save stays where it is and is written
  down as usual a few seconds later, so a failure here reports itself and does not
  stop the update.

## 1.13.0 — 2026-09-01

### Added
- **Test a Bill, beside Test a Purchase on the summary page.** Describe a
  recurring bill the way you would when adding one - amount, how often, which
  days, when it starts and stops - and see whether it would take you below $0,
  on what date, for how long, and where your lowest point would be. If it never
  does, it names the day your balance is at its lowest anyway.

  It is the same form as Add Recurring Expense, field for field, so describing a
  bill to test it and describing one to create it are the same exercise. Nothing
  is created: it only answers the question.

  The dates it counts on come from the same rules that generate real recurring
  entries, rather than being worked out separately for the preview. A forecast
  that quietly disagreed with what the app would actually do would be worse than
  not offering one.

### Fixed
- Test a Purchase kept its last answer when reopened, so a fresh question could
  be read against a stale verdict. Both it and Test a Bill now clear when closed.

## 1.12.1 — 2026-09-01

### Fixed
- **The update screen sat there after the update had already finished.** It
  waited for the wrong version to appear: which one to expect was worked out
  before the update started, from a value that is never filled in on that
  request, and it fell back to the version being replaced. So it compared the
  freshly updated application against the one it had just replaced, waited ten
  minutes, and then reported a failure that had not happened.

  It now asks the updater what it actually did. It also stops straight away when
  a run genuinely fails, instead of waiting out the full ten minutes to report
  something already recorded, and says which version it arrived at.

  Nothing was wrong with any update that appeared to hang - only with the screen
  watching it. Closing the tab was always enough.

## 1.12.0 — 2026-08-31

### Changed
- **Entries are no longer marked paid by hand.** Right-clicking an amount, or
  holding it on a phone, used to offer "Set to Paid". The evening prompt now asks
  whether each forecast entry happened, and answering yes is what marks it - so
  there were two ways to say the same thing, and the older one was a gesture
  nothing in the app mentioned.

  The green tick stays. Paid stops being something you assert and becomes
  something the app knows because you told it, in the one place it asks.

  Two things go with it: marking a whole week or month paid in one gesture, and
  un-marking. A wrong paid state is now corrected by editing the entry.

- **Moving an entry into the future returns it to being a forecast.** It becomes
  unpaid again and gives back whatever it had consumed - but only to a forecast
  still ahead of you. One whose date has passed belongs to a period that is over,
  and adding money back to it would raise a projection for days you cannot spend
  in. Moving an entry to today or into the past changes only its date: what
  happened, happened.

### Added
- **A week or month that is partly paid now looks it.** Those views only ever
  showed the tick when every entry underneath was paid, so three of four settled
  looked exactly like none. A dash now means some, a tick means all.

- **Test a Purchase says when, not just whether.** Alongside the amount it now
  gives the date a purchase would put you under, how long you would stay under,
  and the date of your lowest balance. When the forecast runs out before you
  recover it says so, rather than implying a recovery it cannot see.

### Fixed
- **Dates are now the ones on your calendar, not the server's.** Fifty-seven
  places decided what "today" was by asking the machine the app runs on. On a
  server set to UTC - which is most of them, and every Docker one - that is
  tomorrow for the last several hours of the day in the Americas, which is why
  editing a recurring entry could refuse in the evening and work again in the
  morning.

  It affected far more than that one message: which entries counted as forecasts,
  which the recurring pages showed, what deleting a category or a bud considered
  past, the dates new accounts were seeded with, and when the balance reminder
  thought it was due.

  Timestamps that record when the server did something are unchanged, as is the
  password-reset expiry, where reading one side in a different zone would have
  broken resets in exactly the places this helps.

- Editing or moving an entry no longer quietly marks it unpaid.
- An entry typed on the weekly grid is now born with the same paid state as the
  same entry typed on the day view.
- Confirming an entry shows its tick straight away instead of on the next reload.

## 1.11.1 — 2026-08-31

### Fixed
- The update screen added in 1.11.0 showed a broken image where the Blankee mark
  should be. The logo file it uses had never been added to the repository - it
  existed only on the machine it was drawn on, so every installation was missing
  it. The file now ships with the application.

## 1.11.0 — 2026-08-31

### Added
- **Updating now shows you what is happening.** Applying an update used to leave
  the admin page as it was, with a notice that something had been requested -
  while underneath, the application was being replaced and could not answer for
  most of a minute.

  There is now a screen for it: the Blankee mark with a hammer at work, the same
  one shown while a new budget is being built, and a bar counting down the minute
  a run takes. The page reloads itself at the end. If it comes back still running
  the old version the update has not landed yet, so it waits out another minute
  and tries again, up to ten times before it stops and says where the log is.

  It knows the update arrived by checking which version is actually answering,
  not by the updater reporting success - those are different things, and the
  difference is exactly what an update screen exists to show.

## 1.10.4 — 2026-08-31

### Fixed
- **The rest of what 1.10.3 fixed.** Answering "not yet" moves two things: the
  entry itself, and the forecast record it belongs to. 1.10.3 made the entry's
  new date save; the record's did not, so the two halves of one fact ended up
  disagreeing and the confirmation could come back for an entry already dealt
  with. Both now move together.

  The column holding the record's date is named differently from the entry's,
  which is how it escaped the first fix.

- A date revised by a bank feed after import - a payment moving from pending to
  posted, most often - was not saved either. Nothing uses that path today, since
  no bank provider ships with the app, but it is the same fault waiting for
  whoever connects one.

## 1.10.3 — 2026-08-31

### Fixed
- **Changing the date of an entry was never saved.** Answering "not yet" to a
  confirmation, or moving an entry to another day, appeared to work and then
  undid itself a few minutes later - once for every entry, every time.

  Entries are held in a fast store and written to the database behind the scenes.
  That write updated every field of an entry except the one that had changed: its
  date. The entry kept its new date only until the fast copy was next discarded,
  and then went back to where it had been.

  Anything that moves an entry in time was affected - deferring a confirmation,
  the move button on the day view, and the same operations on credit card
  entries and card payments.

  Entries already sitting on the wrong date will correct themselves the next time
  anything in that list is edited, which is what prompts the write. There is
  nothing to run by hand.

## 1.10.2 — 2026-08-31

### Fixed
- **Moving an entry to another date could delete it.** Update immediately if you
  use the move button on the day view - it affected income, expenses and credit
  card entries alike.

  The entry usually reappeared to be gone some minutes later rather than at
  once, because it survived in the cache until the cache was next reloaded.
  Moving it again did not help and made a second copy of the problem.

  What went wrong: moving an entry wrote it at its new date and then deleted it
  from the old one, and the deletion was recorded by the entry's own identifier -
  the same identifier the newly written entry was using. The record of the
  deletion then applied to the surviving entry. Moving now changes the date of
  the entry itself and deletes nothing.

  A second guard was added underneath: an identifier belonging to something that
  still exists can no longer be recorded as deleted, whatever asks for it. Any
  entry lost this way is not recoverable from within the app.

## 1.10.1 — 2026-08-30

### Fixed
- **Entries waiting to be confirmed no longer disappear overnight.** The count in
  the menu bar was hidden until the evening reminder had gone out, and that
  reminder is recorded per day - so at midnight the count vanished and did not
  come back until 8pm, while the entries themselves sat there unanswered the
  whole time. It read as the app having forgotten them.

  Entries that fell due on an earlier day now stay in the menu bar until they are
  answered. Today's still wait for the evening reminder, which is the point of
  the reminder: an entry that became due a minute after midnight is not something
  to be asked about at a minute past midnight.

- **The confirmation prompt shows every entry, not the first fifty.** There was a
  cap, so someone with a longer backlog saw a count in the menu bar that the list
  could not account for, and no way to clear it in one sitting. The same number
  also limited the balance reminder's "confirm everything outstanding" to fifty
  entries per run, quietly leaving a backlog behind on exactly the account that
  most needed clearing.

- The installer ended a successful run on a healthy installation with a warning
  about `GET /register` returning 404. That is the correct response once an
  administrator exists - registration closes behind the first account, and the
  route is meant to look like it never existed - but the check treated it as a
  fault and pointed at the error log.

## 1.10.0 — 2026-08-30

### Added
- **Releases are signed, and new installations check the signature.** The
  updater runs as root and runs the installer out of whatever it just fetched,
  so anyone able to publish a release could run code as root on every machine
  that updates. Until now the only thing standing in the way was access to the
  account that publishes.

  Every release from this one is signed. A new installation pins the public key
  at install time and refuses an update that is not signed by it, stopping
  before anything is written, so a machine that rejects an update carries on
  serving what it already had.

  The key is pinned once and never refreshed automatically - not by a later
  install, not by an update. That is the point: a key that arrived with the code
  could be replaced by whoever replaced the code, and the signature would prove
  nothing. Rotating it takes a person at the machine.

  Existing installations are unaffected and keep updating as before. To turn the
  check on, copy `install/allowed_signers` to `/etc/blankee/allowed_signers` and
  set `UPDATE_VERIFY_SIGNERS` to that path in `blankee.conf`. To turn it off
  again, clear that one line.

### Fixed
- **Updates can now apply the web server settings the application needs.** A
  release that required an Apache directive could not reach an installation that
  updates from the admin console - the updater never touches the web server
  configuration - so 1.9.0's cache fix only arrived for anyone who re-ran the
  installer by hand. Browsers on every other machine carried on using stale
  files, which is the problem that change was meant to solve.

  The directives the application needs now live in their own file, apart from
  the configuration belonging to whoever runs the server: hostname, TLS,
  anything added locally. Updates refresh the first and never touch the second.
  If the web server rejects the result, the new file is removed before anything
  is reloaded.

## 1.9.0 — 2026-08-30

### Added
- **A day box for the iOS home screen.** The app can now show today at a
  glance - income, spending, what is left - without being opened. Two endpoints
  serve it: one issues a token from inside a signed-in session, the other
  returns the day.

  A widget runs as its own process and cannot see the app's session, so it
  carries a token instead. The token is generated with 256 bits of randomness,
  shown once, and stored only as a SHA-256 hash: a readable copy in the
  database would be a password sitting in plain text, and nothing needs to read
  it back. It is accepted only on the widget's own endpoints, so a token taken
  off a device grants a view of the day and nothing else - and never the ability
  to issue more tokens, which is why the endpoint that mints them is
  deliberately not one of them. Revoking is immediate and covers every device.

  The date comes from the phone, not the server. A phone in a timezone behind
  the server would otherwise be handed tomorrow.

  Adds a `widget_tokens` table; `install/migrate.py` applies it.

### Fixed
- **Browsers kept using old CSS and JavaScript after an update.** Apache sends
  no cache instructions for files under `/static` on its own, and with none to
  follow a browser invents its own - commonly a tenth of the file's age, which
  for a long-lived file is days. The pages do not carry a version in those URLs
  either, so an updated installation could serve new markup against an old
  stylesheet: elements in the wrong place, or appearing where they should have
  been hidden, with nothing wrong on the server to find.

  Static files now say to revalidate. An unchanged file still answers "not
  modified", so this costs one small question per file rather than downloading
  anything again. **Existing installations need `install/install.sh` re-run to
  pick this up** - updating does not rewrite the web server's configuration.

- The vhost now sets `WSGIPassAuthorization On`. Apache does not pass the
  `Authorization` header to the application without it, which silently breaks
  any client that authenticates that way.

## 1.8.1 — 2026-08-30

### Fixed
- **Logging in could land on a page of raw JSON instead of the dashboard.**
  Every dashboard load asks the server which forecast entries are waiting to be
  confirmed. When a session had expired, that background request was the first
  one to reach the handler that remembers where you were going, so it was
  remembered as the destination - and signing in delivered you to the answer it
  had wanted, printed as JSON.

  The handler always meant to ignore requests like this; its own comment said
  so. It only checked that the request was a GET, and a background request is a
  GET like any other. It now checks that the browser actually asked for a page,
  so links followed while signed out still return you to the right place after
  signing in, and nothing the page fetches for itself can take that spot.

- The count of hidden categories on the dashboard was drawn half again bigger
  on a phone than the identical count on the confirm-entries button, from a
  mobile-only rule that overrode a size the two are meant to share. It also
  fixed the badge's width, which would have clipped the number once more than
  nine categories were hidden.

### Changed
- **Mobile Options opens the app's server screen directly.** It asked for
  confirmation first, which was a question with only one answer: the row exists
  only inside the app, tapping it is already the decision, and the screen it
  opens has its own way out.

## 1.8.0 — 2026-08-29

### Added
- **A Mobile Options entry in the menu, for the iOS app.** The app asks for a
  server address the first time it is opened and remembers it, which left no
  visible way to point it somewhere else afterwards - only a gesture nobody
  would find on their own. The profile menu now carries a Mobile Options row
  that names the server this app is pointed at and opens the app's own server
  settings, where it can be changed or forgotten.

  The row is hidden unless the page is running inside the app, and that is
  decided in the browser rather than on the server. Nothing in a request says
  which client is asking, and adding a user-agent check would charge every page
  render for something only the app needs. An older app build, or any real
  browser, simply leaves the row hidden - a menu item that does nothing is worse
  than no menu item at all.

## 1.7.2 — 2026-08-27

### Changed
- **Balance corrections go where automatic adjustments already went.** 1.7.0
  gave them a new Autobalance category. It should not have: the app has
  reconciled against bank balances since long before the balance reminder
  existed, and that path never used a category of its own - a current-account
  adjustment goes to Uncategorized, a card adjustment to that card's
  Uncategorized, and savings to a savings_adjustments row with no category at
  all. One idea now has one convention again.

  The category is removed by migration, which moves any entries already in it to
  Uncategorized first. They are not discarded: each one is the difference between
  the app and a real balance, and deleting it would put the two back out of step
  by exactly that amount.

### Fixed
- The Autobalance category carried the `is_auto_adjustment` flag, and the credit
  branch of the bank reconciliation picks its target by scanning for that flag
  and keeping the last match. Which category a bank adjustment landed in would
  therefore have depended on the order rows came back.
- The paid, late, negative and below-threshold markers sat 3px too far right on
  the week grid and the month calendar, where the cells are narrower than on the
  day view, so a marker could overhang its cell and meet the one in the next
  column.

## 1.7.1 — 2026-08-27

### Fixed
- **Tomorrow's entries appeared in the confirmation prompt.** "Today" was taken
  from the server's clock rather than the user's. The Docker image runs UTC, so
  for anyone west of it the server is already on tomorrow's date through their
  evening - from 5pm Pacific, say - and the next day's forecast entries were
  listed as due.

  The same mistake affected the balance reminder, which read the stored balance
  for the server's date: west of UTC that fetched tomorrow's row, so the figure
  offered for reconciliation included a day the user had not had yet. And the
  boundary deciding whether a new entry is a forecast or a record used the
  server's date too, so an entry dated tomorrow could be written as a record.

  All of them now use the date where the user is, which the browser already
  reports on every visit. An account that has never loaded a page since that was
  introduced has no timezone recorded and still falls back to the server's date.

## 1.7.0 — 2026-08-27

### Added
- **Savings and credit cards can be balanced too.** The balance reminder asked
  only about the current account. It now asks about each balance separately -
  current account, savings, and every card - because a card balance is a debt
  and savings is not spendable cash, so netting them into one figure would be
  asking a question with no single right answer.

  Each correction is contained to the thing it corrects. Savings uses an
  adjustment row rather than a Savings category entry, which would be a transfer
  and would move the cash balance as well. A card uses a signed entry on that
  card rather than a payment, because a payment is created from an expense
  against the cash balance and would move two figures at once.
- **An Autobalance category** for the corrections themselves. They used to land
  in Uncategorized, which means "this needs sorting out" - a correction does
  not, and mixed in with genuinely uncategorised spending it hid the real
  backlog. Having them together also makes them add up, which is what turns a
  run of corrections in one direction into a visible signal that something
  upstream is wrong.

### Changed
- **Only balances no bank feed covers are offered.** Checked per account type,
  since a checking feed says nothing about whether savings is kept current, and
  a linked card says nothing about the others. When a feed covers everything,
  the reminder is not sent at all rather than opening an empty prompt.
- **The entry confirmation prompt waits for its notification.** Entries fall due
  at midnight and the prompt used to appear as soon as a date rolled over,
  asking about a day that had barely started. Nothing appears now until the
  notification for that day has actually gone out.
- The confirmation launcher moved from a floating bubble at the bottom left into
  the nav bar, beside the support icon, as an icon with a count over its corner.
- Counts across the app now share one treatment: the entries count, the hidden
  categories count and the notification dot are all the same red, and the two
  numbered ones the same size and shape.
- The verification email sent while setting up email delivery now looks like the
  mail those settings will actually send. It was the only message in the app in
  a different typeface and colour.
- The FAQ describes the app as it is: bank import is not available without a
  provider, buckets are forecasts you confirm rather than a way to tweak an
  occurrence, and the confirmation prompt and balance reminder are explained.

### Fixed
- The shortfall marker on the next-period button was positioned by reaching
  backwards over the button from a sibling element, with one hard-coded offset
  for desktop and another for mobile - so it drifted off the corner whenever the
  button's size changed. It is part of the button now and needs no offsets.
- The paid, late, negative and below-threshold markers on entries and remainders
  sat beneath the current week/month outline and were crossed by it. The paid
  one needed its cell raised as well as the badge: the cell is a stacking
  context, so nothing inside it could rise above the outline on its own.
- A saved cadence could not have its weekday unticked. The settings page only
  ever ticked boxes and never cleared them, so Friday - which is checked by
  default - came back on every render whatever had been saved.

## 1.6.0 — 2026-08-27

### Added
- **End-of-day entry confirmation.** Nothing ever resolved a forecast entry
  whose day had passed, so an unconfirmed forecast stayed in the totals
  indefinitely. At a time you choose, a prompt now lists the day's forecast
  entries and lets you confirm each one, correct its amount, push it to
  tomorrow, or skip it.

  An entry disappears in exactly two cases, both of them an answer you gave:
  skip, or a push that lands on a date the category already has an entry for.
  There is no sweeper and no automatic expiry - an unanswered entry keeps being
  asked about until you answer it.
- **Balance Reminder.** On a cadence you set in Settings, a reminder asks whether
  you want to reconcile against your real bank balance. If you say yes, any
  outstanding confirmations are answered and the difference between the app and
  your bank is recorded as a single Uncategorized entry. Cash only - credit
  accounts are never touched. Nothing is changed unless you say yes, and
  declining costs nothing: the next occurrence asks again.
- **Per-type email notifications.** Email was a single switch, so wanting the
  evening reminder meant accepting a mail for everything else. Each kind of
  notification now has its own switch, all on by default, under the general
  switch that still gates them all.
- Explanatory tips on every option in Settings and in the recurring income,
  expense and credit-expense forms - 155 of them, replacing the static
  descriptions that used to sit under a handful of settings.
- `tzdata`, so timezone-aware scheduling works on a slim image that ships
  without the system database.

### Changed
- **An entry dated today is a real entry when no checking account is synced.**
  Previously anything dated today or later became a forecast, so recording
  today's spending created a second forecast beside the first rather than
  consuming it. With no bank feed there is nothing that will ever confirm it, so
  what you type for today is the record.
- **A manual entry now depletes the occurrence whose period contains it.** For a
  Wage or Bill that is the most recent one due, so paying rent on the 3rd
  consumes the 1st's forecast rather than next month's. For an Allowance it is
  the next one forward, because a period that has ended should not absorb what
  you spend today. This replaces a fixed 45-day look-back that was too long for
  a weekly cadence and shorter than the cadence itself for a yearly one.
- Answering a confirmation updates the page in place - entries, totals and
  remainders - instead of reloading it.
- Bank Accounts is hidden from the profile menu unless an account or connection
  exists. The default provider connects nothing, so on a stock install the menu
  offered a page that could not work.

### Fixed
- The days-late badge counted from today rather than from the date the entry was
  originally due, so an entry pushed this evening showed nothing until tomorrow.
  It now reads 1 the moment it is pushed. Seven places computed this; all seven
  agree now.
- Manage Recurring showed the previous and next occurrence side by side only for
  Wages and Bills. Allowances saw just the upcoming one, with no way to tell
  whether the period just gone had been spent.
- `Email Notifications` could not be turned on. The switch read a variable that
  was never declared, so every click threw before saving and a refresh showed
  the unchanged value - which looked like the switch turning itself off.
- `/get_dashboard_d_data` omitted `original_date`, so the days-late badge
  survived a full page load but vanished on any in-place refresh.
- A credit-account answer did not recalculate the card's daily balance, leaving
  the card showing a balance for spending that no longer existed.
- The evening prompt notification could accumulate: a read one saying "3
  entries" sat under an unread one saying "11". There is now exactly one, and it
  removes itself once nothing is left to confirm.
- A user setting written to Redis but absent from the flush worker's column list
  never reached MySQL, so it was lost on the next cache cycle.

## 1.5.0 — 2026-08-26

### Added
- `TRUST_PROXY`, for running behind a reverse proxy. Off by default, and set to
  the number of proxies in front - `1` for a single nginx. Only then are
  `X-Forwarded-For` and `X-Forwarded-Proto` believed, so the app sees the real
  client address and the scheme they actually used instead of the proxy's
  address and plain http.

  Off by default because these are ordinary request headers: an instance that
  trusts them while being directly reachable lets any client claim any address
  and any scheme.
- The session cookie is now marked `Secure` when `APP_URL` names an `https://`
  address, so it stops travelling over plain HTTP. `SESSION_COOKIE_SECURE=0`
  overrides it for the case where the same instance must also be reachable over
  http on a LAN - without that escape hatch the browser silently withholds the
  cookie and the login page loops.

### Fixed
- The README said certbot could be pointed at a non-standard TLS port. It
  cannot: Let's Encrypt validates on port 80, port 443, or DNS, and there is no
  challenge that reaches a service on 18420, so following that advice fails at
  issuance. Replaced with **Putting it on the internet** - DNS, the three
  certificate routes with a worked nginx example, and the two settings the
  application needs.
- A new **If the address changes** section. Moving to a new IP or hostname
  leaves the site working while `APP_URL` still names the old address, so the
  only visible symptom is that emailed password-reset links go nowhere.

## 1.4.1 — 2026-08-26

### Changed
- The log viewer is 875px wide, matching every other page rather than running to
  1600px and overhanging the navbar above it. The table scrolls inside its own
  box instead of widening the page.
- On screens 600px and under - this stylesheet's phone breakpoint everywhere
  else - each log entry becomes a card with its fields stacked and labelled,
  rather than nine columns dragged sideways. Cells with nothing in them are left
  out, so an entry with no endpoint or user does not show empty rows saying so.
- **Logs** moved out of the profile menu into its own section on the admin
  console, beside Updates.
- The caret on the current-period button is slightly larger and sits about 5px
  lower. Still in em, so it scales as one piece with the glyph beneath it.

### Removed
- The **Source code** entry in the profile dropdown. It was there because the
  footer did not reach every page; since 1.2.0 it does, so the AGPL section 13
  link is still on every page, signed in or not, from one place instead of two.
  `THIRD-PARTY-NOTICES.md` records the change and what to keep in mind if the
  footer is ever moved.

## 1.4.0 — 2026-08-26

### Added
- **A log viewer, at `/admin/logs`.** Filter by level, tag, user, endpoint or
  request id, search message text, page through, and export what matches as CSV.
  Reached from **Logs** in the profile menu, behind the same `@admin_required`
  as the rest of the console.

  This existed as a separate Flask application with its own database of users.
  It is part of Blankee now because the only people who should read these lines
  are the ones the app already authenticates, and a second account to create and
  rotate is a poor trade for a page that renders a file. It needed no new
  dependencies.

  It defaults to reading only the live file. Archives are kept for 180 days, and
  parsing every one of them at 50,000 lines each is nine million lines to render
  one page — a year-old instance would time out on its own log viewer, which is
  precisely when someone needs it. "Last 14 days" and single-day views are one
  click away, and the page says how many files it read.

### Changed
- **Blankee's Apache logs move to `/var/log/blankee`**, owned `root:www-data`
  and mode 750. That is what lets the viewer read them as the web user. The
  alternative was adding `www-data` to `adm`, which also grants `syslog`,
  `auth.log` and `mail.log` — too much for a page that lists log lines.

  A side effect worth having: the files are no longer under `/var/log/apache2`,
  so Debian's apache2 logrotate rule cannot see them, and the 23:59 job is the
  only thing rotating them. The directory split 1.3.0 introduced to dodge that
  rule is no longer a workaround, just where the logs are.

  **Existing installations must run the installer once** — the path is set in
  the Apache vhost, and the updater reloads the WSGI application, not the vhost.
  Until then the viewer explains what to run instead of showing an empty table.

## 1.3.1 — 2026-08-26

### Added
- Repository tooling, not application behaviour: pushing a `v*` tag to the
  public repository now cuts a GitHub release, with the body taken from
  `CHANGELOG.md` rather than retyped. Nothing in Blankee reads releases - the
  updater compares `VERSION` over HTTPS - so this is for people: a readable
  summary on the repository front page, and a feed anyone running an instance
  can subscribe to, which a bare tag cannot provide.

  The notes reach back to the previous tag rather than covering one version,
  because public `main` is a squash of private `main` and one published release
  can carry several private versions - 1.2.0 shipped 1.1.5 inside it.

## 1.3.0 — 2026-08-26

### Added
- The installer now installs the daily log rotation it always shipped but never
  scheduled. `/etc/cron.d/blankee-logs` runs `rotate_blankee_logs.sh` at 23:59
  and keeps a dated copy of each day for 180 days.

  The dated copies go to `/var/log/blankee`, not beside the live logs. Debian's
  stock apache2 logrotate rule globs `/var/log/apache2/*.log` on a 14 day cycle,
  so a copy left there would be rotated again and deleted on day 14 - silently
  cutting the retention this exists to provide to a fortnight. Set
  `BLANKEE_ROTATED_LOG_DIR` to move them; unset, the script behaves as before.

### Changed
- The self-updater writes its progress to `/var/log/apache2/blankee_error.log`
  as well as to the journal, as one JSON line per message tagged `UPDATE`,
  matching the shape the application already writes and the log viewer already
  parses. Failures are logged at `ERROR`. An update is now visible in the log an
  operator already reads instead of only in a second place they have to know
  about. The journal is unchanged, so `journalctl -u blankee-update` still works.

  It appends only to a log that already exists, never creating one: that keeps
  root from guessing an owner and mode for a file Apache manages, and means
  installations with no Apache write nothing.

## 1.2.2 — 2026-08-25

### Fixed
- `install/blankee_update.py` shipped without its executable bit, so the command
  the README gives for checking an update by hand -
  `sudo ./install/blankee_update.py --dry-run --force` - failed with
  `Permission denied` on every installation. The admin console was unaffected,
  because systemd invokes the file through `/usr/bin/python3`; it was only the
  path an operator reaches for when the updater itself is the problem.

### Changed
- The footer logo is 22px rather than 20px. Matching cap heights exactly leaves
  a wordmark looking smaller than the text beside it, because it carries no
  ascenders past its own letters.

## 1.2.1 — 2026-08-25

### Fixed
- The Buy Me a Coffee widget's close button sat on every page. It is created
  hidden and the vendor only reveals it on narrow screens, because elsewhere its
  floating button doubles as the close control - and 1.2.0 hides that floating
  button, so the close button was forced visible unconditionally to compensate.
  It is now shown only while the overlay is actually open, read off the iframe's
  inline transform since the widget marks the open state nowhere else.

## 1.2.0 — 2026-08-25

### Added
- A **Buy me a coffee** button in the footer, opening the widget centred on
  screen and sized to fit the viewport.
- A copyright line in the footer.

### Changed
- The navbar logo now goes to your own landing page rather than to
  `blankee.io`. Signed-out pages still point at the marketing site, which is
  the only useful destination when there is no account to land in.
- The current-period button uses Font Awesome Free's calendar-day icon, so it
  renders the same with or without a Pro licence.
- The footer wordmark is sized to the text beside it rather than to a round
  number of pixels: the wordmark fills 0.434 of the SVG's box, so 20px puts it
  at the cap height of the 12px text it sits next to.
- The "member since" badge sits above the current-week outline on the dashboard
  and three-month views.

### Fixed
- The footer was missing from the dashboard summary page - the one full page
  that never included it.
- The caret on the current-period button sat lower on hover than at rest. It
  was a `fa-caret-down` glyph, and two fonts hinted at two different pixel
  sizes do not keep their ink in the same relative place, so the button's
  hover `scale(1.2)` re-rasterised both and they drifted apart. It is drawn
  with borders now, which is pure box geometry with nothing to hint.
- The current-period button's hover matches the other navigation buttons.

## 1.1.5 — 2026-08-25

### Added
- With automatic updates **off**, the nightly timer now still checks, and
  records what it found. An operator who has not opted into unattended updates
  should still be told that an update exists.
- When one is waiting, administrators see a small orange cloud icon in the
  footer, and are offered it once in a dialog with **Update**, **Dismiss**, and
  **Do not show again for this update**. The checkbox is remembered per update,
  so the next one asks again. Only administrators see either: nobody else can
  act on it.

### Changed
- The Updates section uses a cloud-with-arrow icon, and shows a spinner while
  checking rather than spinning the download arrow.
- The administrator tag in the user list reads `Admin`, and just `A` on screens
  600px and under.

### Fixed
- The automatic-update switch rendered as a small dark box instead of the orange
  pill used everywhere else. The rules that size and colour a toggle are scoped
  to `.profile-form`, and the Updates section had none — so it now uses the same
  form and `.input-group` markup as the rest of the console.

## 1.1.3 — 2026-08-25

### Fixed
- The version line and the automatic-update toggle now line up with the rest of
  the administrator console. Both sat hard left with their control pushed to the
  far right, while every other row puts its label in the same right-aligned
  column, so the Updates section did not read as part of the same form.

## 1.1.2 — 2026-08-25

### Fixed
- Corrected the 1.1.1 note above, which claimed that taking 1.1.1 was enough to
  install the missing timer. It is not: an update is carried out by the updater
  already running, so a fix to the updater takes effect on the update after the
  one that delivers it.

## 1.1.1 — 2026-08-25

### Fixed
- Updating now installs changed systemd units. It did not before, so 1.1.0
  shipped an automatic-update toggle whose nightly timer was never installed:
  the switch saved its setting and nothing acted on it. `install.sh` grew
  `--units-only` for the purpose, so the installer stays the only place those
  units are defined.

  **Taking 1.1.1 does not close the gap by itself.** The updater that performs
  an update is the one already running, so 1.1.0's updater installs 1.1.1's code
  while still following 1.1.0's steps. Either run
  `sudo ./install/install.sh --units-only` once, or take the update after this
  one, which will do it. This is inherent to updating in place, and applies to
  any future change to a unit file.
- The toggle now says so if the nightly timer is missing, rather than reporting
  success for a setting nothing will act on.

## 1.1.0 — 2026-08-25

Updating, from the administrator console.

### Added
- An **Updates** section at the top of the administrator console: the running
  version, and a button that checks for a newer one. If there is an update it
  offers to install it — pulling the code, installing any new dependencies,
  applying migrations and reloading.
- **Update automatically**, off by default. When on, a nightly timer checks at
  midnight and installs anything newer. Turning it off takes effect immediately.
- The check also notices when the installed Python packages do not match
  `requirements.txt`, or when a migration is outstanding, and says so — but only
  when something is wrong.
- `install/check_requirements.py`, which fails if the code imports something
  `requirements.txt` does not declare. That is the class of bug that made `httpx`
  and `PyJWT` break clean installs.
- The version now appears in the footer of every page.

### Changed
- The documented upgrade steps were wrong in two ways and are now right. They
  omitted `pip install -r requirements.txt`, so a release adding a dependency
  failed at import; and the `migrate.py` command supplied no database
  credentials, so it exited immediately with "Missing environment variables".

### Security
- The web server cannot apply an update itself, and gains no privilege from this
  feature. It writes a request flag into a file it owns; a root-owned systemd
  unit reads that flag, treats it as hostile input, and does the work.
- Reloading touches the WSGI script rather than restarting Apache, so no request
  is dropped. Measured: 120 of 120 requests survived a reload; an Apache restart
  dropped two.

### Notes
- An update refuses to run if the working tree has local modifications, verifies
  the existing schema before changing anything, and stops at the first failure
  rather than pressing on. There is no automatic rollback: a code rollback cannot
  undo an applied migration, so it would risk newer schema under older code.

## 1.0.0 — 2026-08-24

First published version.

### Added
- Budget tracking and forecasting: income, expenses, credit accounts, recurring
  items with buckets, savings, and daily, monthly, three-month and yearly
  dashboards.
- Redis-first storage with a background worker persisting to MySQL, so ordinary
  use never waits on the database.
- An administrator console: user creation, email delivery configuration with a
  verified sending address, and per-user data reset.
- Two supported installations — a single script for Debian and Ubuntu using
  Apache with mod_wsgi, and a Docker image with Compose. Both install
  everything, generate their own secrets, and serve on port 18420, leaving 80
  and 443 free.
- An idempotent migration runner that records what it has applied and verifies
  the resulting schema.
- Administrator password recovery for an instance with no working mail
  configuration, gated on a flag only someone with server access can set.
- Font Awesome Pro is used when present and falls back to a bundled Free build
  otherwise, so every icon renders either way.

### Security
- The web user cannot write in the configuration directory. Write permission on
  a directory is the right to replace what is in it, which would have allowed
  the virtualenv that root installs into, and the file that loads the
  application, to be swapped out.
- The installer no longer sources `.env`, which the web user owns; database
  credentials for root-run tooling live in a root-only file instead.
- `SameSite` and `HttpOnly` are set explicitly on the session cookies.

### Fixed
- `httpx` could not be used at all on a clean install. `hyper` was pinned but
  never imported, and it pulled in an old `hyperframe` that uses
  `collections.MutableSet`, removed in Python 3.10 — so constructing an HTTP
  client raised `AttributeError`, which also meant push notifications were
  broken on every fresh install. `hyper` and `apns2` are both gone; neither was
  imported anywhere.
- `PyJWT` is now declared. It was imported by the push-notification code and
  present only because something else happened to install it.

### Notes
- This is the first release, so there is nothing to upgrade from. Later entries
  will describe what changed and anything an operator must do by hand.
- An installation made before the dependency fix above keeps the broken packages,
  because `pip install -r requirements.txt` does not remove what the file no
  longer names. Clear them once with
  `pip uninstall -y apns2 hyper hyperframe h2`.
