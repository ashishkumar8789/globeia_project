# PaperTrail

PaperTrail helps document operations teams choose the orders to work on each morning. Customers can look up a single order with their reference and email. The app uses React, TypeScript, Express and SQLite through Node's built-in `node:sqlite` driver.

## [▶ Watch the PaperTrail demo](PaperTrail.webm)

**3 min 19 sec · Narrated by Ashish · English captions** · [Download the video (WebM, 16 MB)](https://raw.githubusercontent.com/ashishkumar8789/globeia_project/main/PaperTrail.webm)

I show how I prioritize overdue orders, put an order on hold, resume it and check its status as a customer. At 2:34, I walk through the code that ranks the queue.

[![Open the narrated demo showing the PaperTrail operations dashboard](screenshots/overview-1440.png)](PaperTrail.webm)

[Globeia internship assignment](https://app.notion.com/p/Globeia-engineering-internship-take-home-task-43fbc3bcfe7681d281ace140ae609596) · [Phone preview](screenshots/overview-390.png)

## Run and test

Use Node 22.13+ and npm. Run these three commands from the repository root after cloning.

```sh
npm ci
npm test
npm run demo
```

Open [PaperTrail](http://127.0.0.1:3000). The demo command builds the app, creates the SQLite database and starts the server. No account, database service or environment file is required. Node 22.13 prints an experimental warning for SQLite.

- [Operations](http://127.0.0.1:3000/) starts with 12 orders, 11 open, 4 overdue, 4 at risk and 2 held. PT-1009 counts as both held and overdue.
- [Today’s queue](http://127.0.0.1:3000/queue) has 9 actionable orders. Change capacity to 5 to see which orders make the cut. Open PT-1002 to try a hold, resume and advancement.
- [Tracking](http://127.0.0.1:3000/track) accepts **PT-1003** and **mei.tanaka@example.com**. Try **PT-1004** and **lucas.pereira@example.com** to see a paused order.
- For a separate customer-only instance, run `npm run start:tracking` from another terminal after the build. [Port 3001](http://127.0.0.1:3001/track) serves tracking and blocks staff APIs. The staff server on port 3000 includes a local preview of the tracking form.

## Part 2 — Choosing today's work

The [queue](server/queue.ts) puts the earliest commitment first. For each active order I use whichever comes first, the service target or the customer's requested date. This catches cases like PT-1007, where the customer needs the document on January 12 and the service target is January 13. Ties favor the longest wait in the current stage, then reference for a stable result.

The list stops at the operator’s capacity, initially ten. Every row explains the priority and suggests an action for its stage. Holds get their own review list, so blocked orders stay visible without taking those slots.

This can rank a very late request awaiting an external authority ahead of an issued document that could ship in five minutes. Before adding more rules, I’d ask the lead which steps the team can actually unblock and whether a quick follow-up costs the same as a full document review.

## Rules and data decisions

- **Calendar.** [The default date](server/rules.ts) is Monday, January 11, 2027. Override `BUSINESS_DATE` with a YYYY-MM-DD value and restart. Business dates use UTC calendar arithmetic. The first weekday after receipt counts as day one. Holidays count when they fall on weekdays. Police certificates take 10 working days, apostilles 7 and fingerprinting 3.
- **Urgency.** A past due date makes an undelivered order overdue. Today through the next two weekdays is at risk. A customer request influences prioritization without changing the contractual due date. Missing customer deadlines stay empty. Tracking shows the calculated service target.
- **Progress.** Received → Documents checked → Submitted → Issued → Delivered. No skipping, rewinding or changing a delivered order. A hold preserves the stage and keeps the SLA clock running because the brief defines lateness for all undelivered orders. The pipeline groups holds by their underlying stage. Resuming starts a new stint in that stage. Each change updates the stage date to the configured business day. Audit entries use actual UTC timestamps, displayed in local time.
- **Import.** [orders.json](orders.json) contains all 12 supplied records. SQLite preserves PT-1003’s mixed-case email and trailing space. Only lookup ignores case and surrounding spaces. PT-1007 and PT-1008 remain separate. For held orders, SQLite stores the original stage from `heldFrom` alongside a hold flag. PT-1009 retains its null reason with a visible review prompt. Every new hold requires a nonblank reason. No staff names or earlier activity are inferred from the sample.
- **Persistence.** The database is initialized once at `data/globeia.sqlite`. Set `DATABASE_PATH` to a fresh file to start another copy. Use `SEED=false` with a fresh path to see an empty application. An operator enters a name when confirming each change. The server rejects stale versions and records the change and audit entry in one transaction.
- **Privacy.** Both reference and email must match. Wrong credentials return one generic error. The public response contains only customer-facing fields. Internal reasons, operator names, history and queue rankings stay on the staff side. Lookup attempts are limited to 30 per minute per IP.

## How the pieces fit together

| Route | Purpose |
| --- | --- |
| GET /api/orders?capacity=10 | Load summaries, stages, recent changes and the ranked queue. Capacity accepts 1 to 50. |
| GET /api/orders/:ref | Read the current version, dates and history. |
| POST /api/orders/:ref | Send action, version and actor. Hold also needs a reason. The server chooses the destination. |
| POST /api/track | Send ref and email in the body. The response is excluded from caching. |

For example, [the confirmation dialog](src/Confirm.tsx) sends a change through [the detail view](src/Detail.tsx). [The API](server/app.ts) checks its fields, [the rules](server/rules.ts) validate the transition and [the store](server/store.ts) commits the change. React waits for the updated record. A second tab with an old version gets HTTP 409 and must reload before confirming.

## Learning and AI use

I spent about **2–3 hours learning API calls and backend integration**. The new tool for me was `node:sqlite`. One detail worth understanding was how a synchronous database write fits into an asynchronous request. The browser awaits the HTTP response. On the server, the driver runs each SQL statement synchronously. A transaction groups the order update and history insert so an error in the second statement rolls back the first. The rollback test demonstrates this with a deliberately failing audit insert.

I used Codex to build the interface, implement the API and database rules, write tests, and produce screenshots and a captioned browser recording. I recorded the narration in my own voice. Codex helped reduce background noise and synchronize my recording with the screen actions.

The first implementation assumed that holds extended the due date. Reading the assignment exposed the problem with that assumption. The final logic keeps the original deadline and tests that PT-1009 is still overdue after it resumes. Automated checks also covered duplicate edits, the exact sample totals and the public response fields.

## Verification and next steps

`npm test` runs the rule, persistence and HTTP tests. One test intentionally produces a server-side SQLite error to check that the caller receives a generic response. For the optional browser suite, after building, run `npx playwright install chromium` once and then `npm run test:browser`. Playwright uses a separate in-memory database on port 4317 and captures [screenshots](screenshots) at desktop and phone sizes. The suite checks 1440, 1280, 768 and 390 pixel widths.

This is a local take-home application. Staff access relies on a trusted environment and self-reported names. Before deployment I would add authenticated staff access, protect the network boundary and ask operations how to distinguish work awaiting an external party. The current list filters a full snapshot in the browser. Larger datasets would call for server-side filtering and pagination.
