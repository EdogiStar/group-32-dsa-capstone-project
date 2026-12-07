# Build 9 Security Checklist

## Ticket authenticity
- [x] Ticket token is signed with HMAC-SHA256.
- [x] Signature comparison uses `timingSafeEqual`.
- [x] Ticket payload contains only booking reference and issue time.
- [x] Invalid or edited ticket tokens are rejected.
- [x] Ticket signing secret is separate from the login-token secret.

## Staff access and check-in
- [x] Check-in endpoint requires the `staff` role.
- [x] Staff must be assigned to the selected event.
- [x] Only paid bookings can be checked in.
- [x] Cancelled/refunded or otherwise inactive bookings are rejected.
- [x] Tickets for a different event are rejected.
- [x] A conditional SQLite UPDATE prevents duplicate and simultaneous check-ins.
- [x] Duplicate scans return the original check-in time.

## Application security
- [x] Content-Security-Policy blocks inline scripts.
- [x] X-Content-Type-Options is `nosniff`.
- [x] Referrer-Policy is configured.
- [x] Login/signup and check-in attempts are rate limited per IP.
- [x] Secrets are configured through environment variables and excluded from Git.

## Continuous integration
- [x] GitHub Actions runs `npm test` on every push.
- [x] GitHub Actions runs `npm test` on pull requests.

## Known deployment notes
- The rate limiter is in-memory and per Node.js process. A multi-instance production
  deployment should use a shared rate-limit store.
- The QR encoder was not present in the uploaded project. The current frontend
  uses a pinned qrcode-generator CDN script as a temporary integration. Vendor
  the encoder locally before an offline or production deployment.
- Camera scanning requires browser support for `BarcodeDetector` and a secure
  context (HTTPS or localhost); manual code entry remains available.
