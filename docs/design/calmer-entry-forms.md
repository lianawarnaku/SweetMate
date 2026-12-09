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

## Preview-matched grouped rows

The related assignment/date rows, IOU payer/participant rows, and borrowing
owner/borrower rows now share solid rounded cards with internal dividers.
Disclosure labels, selected values and arrows sit together on the left; summaries
can wrap without truncating the names. Inputs have softer borderless fills and
more spacing. The chore date row is separate from optional recurrence/details.
IOU amount typography is larger. Existing controls, validation and save callbacks
remain inside the disclosures.

Verified actual demo forms at 393px width, payer selection and collapse retention,
and chore assignment expansion. No records were created during the form checks.
Workspace typecheck and all 157 mobile test programs passed. Native iOS layout
verification remains for a future explicitly requested TestFlight build.

## Custom split visibility correction

The split-method disclosure previously rendered an empty section until a valid
total and participants existed. Both Equal and Custom amounts now remain available
before a total is entered. Returning to Equal before entering a total also resets
the mode correctly. Custom allocation inputs have person-specific accessible labels.
A test renders the real split-picker JSX with a blank amount and no participants,
checks both radio choices, and executes Custom/Equal selection callbacks.
The actual demo was checked with 10/20/30/15/25 allocations on a $100 total,
over-allocation blocking, and return to Equal. No IOU was submitted during testing.
