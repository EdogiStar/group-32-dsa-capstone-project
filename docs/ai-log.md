# AI log

## Build 4

- **What I asked:** Implement the Build 4 in-memory REST API, services, repository, mock payments, examples, and API tests.
- **What came back:** Added reusable search/sort domain modules because the branch did not contain the Build 2 modules referenced by the prompt, then implemented the API layers and integration tests.
- **What was wrong (or unsure):** The prompt did not specify exact response envelopes or payment status codes, so responses use the resource directly and `402` for `PAYMENT_DECLINED`. The examples use the generated tier id captured from the response in real usage; the compact sample's placeholder should be replaced with that id.

## Build 9

- **What I asked:** Implement signed ticket tokens, staff-only check-in, duplicate and forged ticket rejection, atomic simultaneous-scan protection, security headers, rate limiting, and GitHub Actions tests.
- **What came back:** Added HMAC-SHA256 ticket signing, a staff assignment table, a check-in service, a conditional SQLite update, a staff check-in page, security middleware, rate limiting, tests and CI.
- **What was wrong (or unsure):** The supplied project did not contain the `public/js/qr.js` encoder referenced by the Build 9 prompt. A pinned qrcode-generator browser script is used temporarily through a small local adapter; this requires internet access and should be replaced by a locally vendored encoder. The rate limiter is process-local and is suitable for this single-server capstone, not a multi-instance deployment.
- **What I changed:** Kept the existing SQLite, router and authentication architecture; added a schema migration for check-in timestamps and staff/event assignments; and used a single conditional SQL UPDATE so concurrent scans cannot both admit the same booking.
