-- Migration: one charge paid back in part by someone else
--
-- income_entries.payback_entry: on a forecast of money coming back for one
-- particular charge, which charge - 'expense:<expense_entries.id>' or
-- 'c_expense:<c_expense_entries.id>'. payback_of does the same job for every
-- occurrence of a recurring expense; a row has one or the other. The money,
-- once it comes in, keeps it. Not a foreign key: the charge is in one of two
-- tables, and what is owed outlives a charge filed differently.
--
-- See payback.py.
-- Created: 2026-12-13

ALTER TABLE `income_entries`
  ADD COLUMN `payback_entry` varchar(40) DEFAULT NULL COMMENT 'the charge a forecast of money coming back is for';
