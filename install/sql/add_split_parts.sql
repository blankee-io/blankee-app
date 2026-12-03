-- Migration: one bank transaction filed under several categories
--
-- linked_transactions.split_parts: the entries a split row became, as
-- [{entry_id, category_id, amount, depleted_bucket}, ...]. NULL on a row that
-- is one entry, which is every row before this. imported_to_entry_id and
-- depleted_bucket go on naming the first part, so the previous release still
-- sees a split row as imported.
--
-- category_memory.split_lines: the split remembered for a merchant, as
-- {lines: [category ids], rest: category id} - which categories a charge is
-- shared between and which of them takes what is left. Never amounts; those
-- come from the forecasts. Beside category_id, which it does not replace.
--
-- See bank_split.py.
-- Created: 2026-12-03

ALTER TABLE `linked_transactions`
  ADD COLUMN `split_parts` json DEFAULT NULL COMMENT 'the entries a split transaction became; NULL when it is one';

ALTER TABLE `category_memory`
  ADD COLUMN `split_lines` json DEFAULT NULL COMMENT 'the categories this merchant''s charge is split between';
