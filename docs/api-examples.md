# API examples

Set `AUTH_TOKEN_SECRET` to a random secret of at least 32 characters before starting the server. These examples use `jq` to capture ids and tokens; replace the variables manually if it is unavailable.

```bash
export AUTH_TOKEN_SECRET='replace-with-a-random-secret-of-at-least-32-characters'
npm start
```

In another terminal:

```bash
ORGANIZER=$(curl -s -X POST http://localhost:3000/api/auth/signup -H 'content-type: application/json' -d '{"email":"organizer@example.test","password":"correct-horse-battery","role":"organizer"}')
ORGANIZER_TOKEN=$(echo "$ORGANIZER" | jq -r .token)
ATTENDEE=$(curl -s -X POST http://localhost:3000/api/auth/signup -H 'content-type: application/json' -d '{"email":"attendee@example.test","password":"correct-horse-battery","role":"attendee"}')
ATTENDEE_TOKEN=$(echo "$ATTENDEE" | jq -r .token)

EVENT=$(curl -s -X POST http://localhost:3000/api/events -H 'content-type: application/json' -H "Authorization: Bearer $ORGANIZER_TOKEN" -d '{"title":"Lagos Tech Meetup","city":"Lagos","venue":"Civic Hall","startsAt":"2026-12-05T17:00:00Z"}')
EVENT_ID=$(echo "$EVENT" | jq -r .id)
TIER=$(curl -s -X POST "http://localhost:3000/api/events/$EVENT_ID/tiers" -H 'content-type: application/json' -H "Authorization: Bearer $ORGANIZER_TOKEN" -d '{"name":"General","priceCents":500000,"capacity":100}')
TIER_ID=$(echo "$TIER" | jq -r .id)
curl -s -X POST "http://localhost:3000/api/events/$EVENT_ID/publish" -H "Authorization: Bearer $ORGANIZER_TOKEN"

curl -s 'http://localhost:3000/api/events?q=tech&city=lagos&sortBy=date'
BOOKING=$(curl -s -X POST http://localhost:3000/api/bookings -H 'content-type: application/json' -H "Authorization: Bearer $ATTENDEE_TOKEN" -d '{"tierId":"'$TIER_ID'","quantity":2}')
REFERENCE=$(echo "$BOOKING" | jq -r .reference)
curl -s -X POST "http://localhost:3000/api/bookings/$REFERENCE/pay" -H 'content-type: application/json' -H "Authorization: Bearer $ATTENDEE_TOKEN" -d '{"cardNumber":"4111111111111111"}'
curl -s "http://localhost:3000/api/bookings/$REFERENCE" -H "Authorization: Bearer $ATTENDEE_TOKEN"
curl -s -X POST "http://localhost:3000/api/bookings/$REFERENCE/cancel" -H "Authorization: Bearer $ATTENDEE_TOKEN"
```
