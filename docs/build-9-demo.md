# Build 9 demo and setup

## 1. Configure secrets

Copy `.env.example` to `.env` and replace both placeholder values with different
random strings of at least 32 characters. Do not commit `.env`.

Example PowerShell command to create random values:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Run it twice: use one value for `AUTH_TOKEN_SECRET` and the other for
`TICKET_TOKEN_SECRET`.

## 2. Start and test

```bash
npm test
npm start
```

Open `http://localhost:3000/tickets.html` as an attendee after booking and
paying for a ticket. Paid bookings receive a signed ticket token and QR image.

## 3. Assign a staff member to an event

Create or use a staff account through `/login.html` (signup with the `staff`
role). Keep the staff user's returned `id`.

As the organizer who owns the event, send:

```http
POST /api/events/EVENT_ID/staff/STAFF_USER_ID
Authorization: Bearer ORGANIZER_TOKEN
```

The endpoint verifies that the organizer owns the event and that the selected
account has the staff role. A staff user can see assigned events at
`GET /api/staff/events`.

## 4. Check in a ticket

Sign in as the assigned staff member and open:

`http://localhost:3000/checkin.html`

Choose the event, scan the QR code with a supported browser or paste the signed
ticket code, then select **Check in attendee**. The first valid scan succeeds.
A second scan is rejected and reports the original check-in time.

## 5. Expected security behaviour

- Altering any part of the signed token makes verification fail.
- An attendee cannot call the staff-only check-in route.
- A staff member cannot check in tickets for an event they are not assigned to.
- A paid booking for another event is rejected.
- Cancelled bookings are rejected.
- A single conditional SQLite UPDATE ensures that simultaneous scans cannot
  both set the check-in timestamp.

## QR encoder note

The uploaded project archive did not include the `public/js/qr.js` encoder
named in the Build 9 prompt. This implementation temporarily loads the pinned
qrcode-generator 1.4.4 browser script from cdnjs through a small local adapter.
It therefore needs internet access to display QR images. Manual ticket-code
entry remains available if the CDN is unavailable. For an offline or
production-ready submission, replace this temporary integration with the
course-provided vendored `public/js/qr.js` encoder.
