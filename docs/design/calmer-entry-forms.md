# Essentials-first entry forms

Implemented December 9, 2026 from the owner's selected Essentials first preview.

- Shared manual chore form in My Sweet and Group: title first; compact assignment,
  date/repeat and additional-detail summaries; separate optional notes disclosure.
- New/Edit IOU (including Shopping entry points): description and amount first,
  payer and participant summaries, equal-share summary and expandable breakdown,
  split choices, category/date and optional notes. Custom allocations expand for
  entry. Existing guest-person support, financial locks, validation and durable
  save operations remain in place.
- Borrowing: item first, compact owner/borrower/date sections, visible privacy
  choice, optional notes at the bottom. Existing defaults and save rules remain.
- Shared accent-colored calendar pop-up replaces typed date fields in chores,
  personal tasks, IOUs, repayments, borrowing and Shopping scheduling. Planned
  chore moves retain their allowed-week bounds. Includes month/year navigation,
  selected day, Today, Cancel/Done and optional No date. Selecting a day only
  changes a draft until Done. Calendar arithmetic uses date-only strings.

Validation: workspace typecheck, 157 mobile test programs, leap-year/range and
cancel/commit tests, web export, actual browser form checks and phone-width IOU
layout. Native iOS nested-modal presentation still needs testing in a requested
phone build. No receipt recognition service, schema change or TestFlight release
was started as part of this design update.
