# AGENTS.md — Event Ticketing and Booking System

This file is the permanent development instruction for this repository. The
authoritative requirements are the project brief in `README.md`, the product
backlog in `docs/user-stories.md`, the nine Build documents in `docs/build-1.md`
through `docs/build-9.md`, and the architecture in `docs/architecture.md`.
When these documents conflict or leave a rule open, do not invent a behavior:
record the ambiguity in `docs/ai-log.md` and obtain a project/instructor decision.

## Objective and scope

Build a full-stack event ticketing platform in nine incremental Builds:

- Organizers create, edit and publish events and ticket tiers and see bookings
  for their own events.
- Attendees browse and search published events, book and pay with a mock
  payment flow, cancel and receive policy-based refunds, join waitlists, and
  see their own tickets.
- Staff check in attendees for events to which they are assigned.
- The finished product includes a no-framework website, a JavaScript API, a
  SQLite database, automated tests, CI, security controls, signed QR tickets,
  and documentation suitable for a demo.

The backlog stories are S01–S16. Stretch items (sales dashboard, per-seat
tickets, promo codes, waitlist notifications, partial refunds, and organizer
event cancellation) are explicitly out of scope unless separately approved.

## Required stack and constraints

- Node.js **22.13.0 or newer**.
- JavaScript with ES modules (`"type": "module"`); no TypeScript requirement.
- Frontend: plain HTML, CSS and browser JavaScript; no frontend framework and
  no frontend build step.
- Backend: JavaScript API using Node’s built-in facilities.
- Database: SQLite, using `node:sqlite` as specified by Build 5.
- Tests: Node’s built-in `node:test` and `node:assert/strict`.
- Use only built-in Node/browser APIs and the project’s explicitly vendored
  QR encoder (`public/js/qr.js`) when Build 9 supplies it. Do not install
  packages or add external runtime/build/test dependencies.
- Do not copy implementation code from the reference repository.
- Do not commit secrets, passwords, real credentials, `.env` files, or other
  sensitive material. `.env.example` may contain names and empty/example
  placeholders only.

Do not change the project’s scope, stack, or dependency policy to make a
requirement easier. If a platform limitation makes a stated requirement
impossible, document it before changing direction.

## Architecture and code conventions

Keep the layers from `docs/architecture.md` one-directional:

```text
HTTP routes -> services -> domain rules
                    -> repositories -> data store
```

- `src/domain/`: pure business rules and validation. No I/O, HTTP, services,
  repositories, or routes.
- `src/services/`: coordinates domain rules and repositories. No HTTP details
  and no route calls.
- `src/repositories/`: data access only. No business decisions and no calls to
  services, domain rules, or routes. Keep the memory and SQLite repository
  contracts compatible so services can receive a repository by dependency
  injection.
- `src/db/`: SQLite connection and schema/constraints.
- `src/lib/`: external-facing adapters such as the mock payment gateway,
  password/token helpers, clock, and rate limiter.
- `src/http/` and route modules: request/response translation only. Do not put
  business rules in handlers.
- `scripts/`: manually run demos, benchmarks, seeders, and reproductions.
- `public/`: browser pages, modules, styles, and the vendored QR encoder.
- `test/`: automated tests; tests may use real HTTP and real concurrency where
  the Build requires it.
- `docs/`: architecture, stories, API examples, security notes, debugging
  write-ups, milestones, and the AI log.

Use small, named ES modules and explicit dependency injection. Reuse domain
rules rather than duplicating them in services, routes, repositories, or the
browser. Validate every input and return/throw the documented machine-readable
error code. HTTP errors must consistently use
`{"error":{"code":"...","message":"..."}}`; never expose stack traces.
Use `textContent`, not `innerHTML`, for data rendered in the browser. Every
form control has a label; use buttons for actions and links for navigation.

Money is always a whole integer in the smallest unit (kobo/cents), never a
decimal. Dates are ISO strings. IDs and booking references use cryptographic
randomness from `node:crypto`, never `Math.random`; booking reference lookup
must use a `Map` in the domain core and be O(1).

## Data and state rules

The data model includes users, events, ticket tiers, and bookings with the
relationships and fields described in `docs/architecture.md`. SQLite must use
PRIMARY KEY, FOREIGN KEY, UNIQUE, and CHECK constraints, including
`sold >= 0 AND sold <= capacity`. Every SQL query uses placeholders; never
construct SQL by joining untrusted strings. Data must survive a restart after
Build 5. `DATABASE_PATH` may select a database location; the documented default
is `data/ticketing.db`.

The booking state machine is explicit and tested:

- `pending -> paid` or `cancelled`.
- `paid -> checked_in`, `refunded`, or `cancelled`.
- `cancelled`, `refunded`, and `checked_in` are final.

Illegal transitions raise `INVALID_TRANSITION`. Payment is idempotent with
respect to a paid booking: it must not charge twice. A declined mock payment
leaves a pending booking and returns `PAYMENT_DECLINED`. Payment of an expired
booking returns `BOOKING_EXPIRED`.

## Events, tiers, inventory, and bookings

- An organizer can create an event with title, city, venue, and a valid date;
  it starts as a draft and is hidden from public results.
- Ticket tiers have a whole-unit price, capacity of at least one, and start at
  zero sold. A tier booking is for 1–10 tickets.
- Publishing requires at least one tier. Drafts are not public; unpublishing
  removes public visibility.
- Search matches title or venue case-insensitively; city matches exactly but
  case-insensitively. Date bounds are inclusive, and a date-only upper bound
  includes that entire day. Maximum price compares against the cheapest tier;
  events without tiers are excluded from price filtering.
- Search/filter/sort are pure and never mutate the input list. Sorting is a
  hand-written stable merge sort returning a new array, with ties broken by
  title then ID as specified.
- A failed booking changes nothing. Insufficient inventory returns `SOLD_OUT`.
- Inventory must never oversell. The SQLite path reserves seats with one
  atomic conditional update and uses the changed-row count; do not implement
  the fix as a JavaScript read/check/write, lock variable, or double check.
  Fifty simultaneous attempts for one remaining seat must produce exactly one
  success and 49 `SOLD_OUT`, with sold never above capacity.
- Cancelling releases seats exactly once. Cancelling a booking already
  cancelled/refunded is rejected and cannot release seats again.
- Build 1’s waitlist is FIFO and uses a linked-list queue with O(1)
  enqueue/dequeue/peek/size; do not use `Array.shift()`.

## Authentication, authorization, and privacy

Build 4 may use `x-user-id` only as its explicitly temporary in-memory
mechanism. Build 7 replaces it with bearer tokens everywhere.

- Passwords use `node:crypto` scrypt, a random salt per password, and a
  constant-time comparison. Never store, log, or return a password.
- Login tokens are signed HS256 tokens, expire, and reject any header whose
  algorithm is not HS256. Their secret comes from an environment variable.
- Signup validates passwords of at least eight characters, supports the three
  stated roles (attendee, organizer, staff), returns `EMAIL_TAKEN` for a
  duplicate, and gives unknown email and wrong password the same
  `INVALID_CREDENTIALS` response.
- Missing, edited, or expired tokens return `UNAUTHENTICATED`.
- Enforce authorization on the server, never only in the UI. Attendees can
  read/cancel only their own bookings; organizers can edit only their own
  events; attendees cannot create events. Staff-only actions require staff.
  Preserve the exact ownership error behavior specified by the applicable
  Build (including the S13 distinction between booking access and event
  editing).
- Staff may scan tickets only for assigned events and otherwise have no extra
  capabilities.

## Payment, cancellation, refunds, expiry, and waitlists

Payments are simulated; no real money moves and the mock gateway never sees a
card number. Build 4 initially supports cancellation of unpaid bookings; Build
8 adds paid-booking cancellation and refunds.

The refund policy is a pure, clock-injected function using whole cents and
`Math.floor`. An event that has started raises `EVENT_STARTED`. Seats are
released once even when the refund is zero, and cancellation uses a
compare-and-set on booking status.

Unpaid pending holds expire through a directly testable maintenance job and a
server `setInterval`; expiry cancels the booking, releases seats once, and
does nothing to paid bookings.

Waitlist behavior is strict FIFO: joining requires sold out (`NOT_SOLD_OUT` if
seats remain), duplicate joining returns `ALREADY_ON_WAITLIST`, and a freed
seat is held for the first person only. An unaccepted offer expires and passes
to the next person; accepting after its deadline returns `OFFER_EXPIRED`.
The website shows refund amount before cancellation, offers “Join waitlist”
for sold-out tiers, and displays offer/checkout countdowns.

**Unresolved source ambiguity:** Build 8’s acceptance examples say 100% at 10
days, 50% at 3 days, and 0% at 1 day, while its embedded AI prompt says 100% at
7+ days, 50% at 2+ days, and 0% under 2 days. Do not choose silently. Record
the approved policy in `docs/ai-log.md` and tests when the instructor/project
owner resolves it.

## QR tickets, check-in, security, and CI

- Every paid booking gets a QR representation signed with HMAC-SHA256 using
  constant-time verification. The ticket secret is separate from the login
  secret, comes from an environment variable, and has no production default.
- QR payload contains only the booking reference and issued-at time—never a
  name or email. Treat the explicitly vendored `public/js/qr.js` as a black
  box and only call it.
- `POST /api/checkin` and the check-in page are staff-only. Reject edited/fake
  codes as `INVALID`, cancelled/refunded bookings, codes for another event,
  wrong roles, and duplicate scans (show the first-use time).
- Two simultaneous scans of one code admit exactly one person. Make the
  check-in decision one atomic conditional update, not a read followed by a
  write.
- Add the specified security headers: CSP with no inline scripts,
  `X-Content-Type-Options`, and `Referrer-Policy`. Rate-limit login and
  check-in attempts per IP.
- `.github/workflows/ci.yml` runs `npm test` on every push and pull request
  using Node 22. Tests include forged, duplicate, cancelled, wrong-role, and
  simultaneous-scan cases.

## Testing standards

Every story needs at least one automated test including an edge case, must be
reachable through its required API and screen, must have AI-log coverage for
AI mistakes, and must be merged through a pull request. Tests must cover every
acceptance criterion in the relevant Build, all error codes, pure-function
non-mutation, stable sorting, empty input, invalid transitions, real API
behavior, restart persistence, overselling, authentication/authorization,
refund boundaries, repeat cancellation, waitlist order/expiry, hold expiry,
QR forgery/duplication/cancellation, and concurrent check-in.

`npm test` must run the complete suite and fail on any failing test. Build
milestones also require runnable demos/benchmarks and documented debugging or
security exercises where stated. Tests that need time use an injectable,
controllable clock; do not make boundary tests depend on wall-clock timing.

## Build-by-Build expectations

Each Build starts from the working merged `main` state of the previous Build,
ends with something runnable and demonstrable, and follows: gap lesson, AI
prompt/build, human review and correction, then ship.

Before implementing any milestone, read that milestone’s complete
`docs/build-N.md`, its linked acceptance criteria in `docs/user-stories.md`,
and the preceding Build’s completion state. Treat the relevant Build document
as the implementation checklist and do not begin coding from this summary
alone.

1. **Build 1:** terminal domain core; `DomainError`, crypto IDs/references,
   linked-list FIFO waitlist, inventory rules, O(1) reference lookup, demo,
   benchmark, and no server/database.
2. **Build 2:** pure stable merge sort, publish/list summaries, search/filter,
   backlog acceptance criteria, and first `node:test` suite. S04 requires
   three criteria to be written in class before implementation.
3. **Build 3:** layer/data/state diagrams in `docs/`, explicit tested booking
   state machine, Node `http` router/server, `/health`, static-file serving
   confined to `public/`, JSON 400/404/error shape, configurable port.
4. **Build 4:** in-memory async repositories and injected services; REST API
   for events, tiers, publish, search, booking, mock pay, and unpaid cancel;
   curl examples, OpenAPI documentation where present, and real API tests.
5. **Build 5:** SQLite schema/connection/repository, parameterized queries,
   constraints, seed, persistence across restart, oversell reproduction and
   atomic fix with a failing-if-removed concurrency test. The oversell demo and
   test use 50 simultaneous attempts (the Build brief models this with
   `Promise.all`) and must produce exactly one success.
6. **Build 6:** mock-data browser app with event browse/search/filter/sort,
   event/tier selection, quantity limits, checkout countdown, payment retry,
   sold-out state, accessible labels, safe DOM rendering, and centralized
   `api.js` data access.
7. **Build 7:** scrypt passwords, expiring HS256 login tokens, signup/login/me,
   bearer-token guards, server-side roles/ownership, connected `fetch` UI,
   login/tickets/organizer pages, loading/errors, and auth/privacy tests.
8. **Build 8:** injectable clock, refund policy, paid cancellation/refund,
   compare-and-set seat release, waitlist offers/expiry, pending-hold
   maintenance, countdown UI, complete boundary/concurrency tests, and the
   debugging exercise write-up.
9. **Build 9:** signed privacy-preserving QR tickets, staff check-in page/API,
   atomic duplicate prevention, security headers, per-IP rate limits, CI on
   push/PR, `.env.example`, security checklist, full browser path, and the
   “AI got this wrong” demo story.

Do not claim a Build is complete from code presence alone: run its stated
`Done when` checks and verify the acceptance criteria.

## AI log and documentation

Maintain `docs/ai-log.md` throughout the project. Add at least one entry per
Build and an entry for every important prompt, containing:

1. what was asked;
2. what the AI returned;
3. what was wrong (or `nothing`), and what was changed.

Also keep architecture/state diagrams, user stories and acceptance criteria,
API examples/OpenAPI documentation when the API exists, the Build 8 debugging
write-up, and the Build 9 security checklist. Every AI-generated change must
be human-read, run, tested, and understood by the team.

## Git, review, and completion

For every Build, work on a branch named exactly `build-N` (for example
`build-2`), never push directly to `main`, open a pull request into `main`,
respond to review findings, and merge the reviewed branch. Keep `main` working
as the starting point for the next Build.

A change is complete only when its rules, API, UI where applicable, tests,
documentation, AI-log entry, security/privacy constraints, and required demo
all pass; `npm test` passes; the relevant manual acceptance checks pass; no
secrets or prohibited dependencies were added; and the pull request is merged.
Reviewers should inspect both human- and AI-written lines, error behavior,
ownership, state transitions, atomicity, input validation, data mutation,
accessibility, and documentation accuracy.

## Requirements not verifiable in the current repository

At the time this file was created, the repository contains the brief and
Build 1–9 documents, but not the future implementation tree or several files
those documents reference. The following therefore cannot yet be verified:

- `src/`, `public/`, `test/`, `scripts/`, and `.github/workflows/` contents;
- `docs/api-examples.md`, `docs/debugging-exercise.md`,
  `docs/security-checklist.md`, and Hoppscotch/OpenAPI assets mentioned in the
  README;
- the three S04 publishing criteria, which Build 2 says must be authored in
  class;
- the precise staff-to-event assignment data/authorization mechanism;
- the precise unpaid hold duration and waitlist-offer duration;
- the precise resolution of the Build 8 refund-threshold conflict;
- whether “staff can scan events they are assigned to” has further acceptance
  criteria beyond the README statement.

These are not assumptions. Before implementing the affected behavior, resolve
them with the project owner/instructor and record the decision in
`docs/ai-log.md` and the relevant documentation.
