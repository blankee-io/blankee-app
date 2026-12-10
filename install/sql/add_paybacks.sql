-- Migration: a bill paid back in part by someone else
--
-- recurring_expense.paybacks: who pays part of this plan back, as
-- [{category_id, kind: 'percent'|'fixed', value}, ...] - an income category
-- the money comes into and how much of each occurrence it is. NULL on a plan
-- nobody pays back, which is every plan before this.
--
-- income_entries.payback_of: on a forecast of money coming back, the
-- recurring_expense it comes back for. Each occurrence of the plan has one
-- such forecast per payer, on the same day, in the payer's category. A
-- bigint, like recurring_id, because a plan not yet flushed carries a
-- temporary id that does not fit an int.
--
-- See payback.py.
-- Created: 2026-12-09

ALTER TABLE `recurring_expense`
  ADD COLUMN `paybacks` json DEFAULT NULL COMMENT 'who pays part of each occurrence back; NULL when nobody does';

ALTER TABLE `income_entries`
  ADD COLUMN `payback_of` bigint DEFAULT NULL COMMENT 'the recurring_expense a forecast of money coming back is for';
