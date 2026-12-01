# Build 4 API examples

Start the server with `npm start`. These examples use `jq` only to capture ids; replace the variables manually if it is unavailable.

```bash
EVENT=$(curl -s -X POST http://localhost:3000/api/events -H 'content-type: application/json' -H 'x-user-id: organizer-1' -d '{"title":"Lagos Tech Meetup","city":"Lagos","venue":"Civic Hall","startsAt":"2026-12-05T17:00:00Z"}')
EVENT_ID=$(echo "$EVENT" | jq -r .id)
TIER=$(curl -s -X POST "http://localhost:3000/api/events/$EVENT_ID/tiers" -H 'content-type: application/json' -H 'x-user-id: organizer-1' -d '{"name":"General","priceCents":500000,"capacity":100}')
TIER_ID=$(echo "$TIER" | jq -r .id)
curl -s -X POST "http://localhost:3000/api/events/$EVENT_ID/publish" -H 'x-user-id: organizer-1'
curl -s 'http://localhost:3000/api/events?q=tech&city=lagos&sort=date'
BOOKING=$(curl -s -X POST http://localhost:3000/api/bookings -H 'content-type: application/json' -H 'x-user-id: attendee-1' -d '{"tierId":"'$TIER_ID'","quantity":2}')
REFERENCE=$(echo "$BOOKING" | jq -r .reference)
curl -s -X POST "http://localhost:3000/api/bookings/$REFERENCE/pay" -H 'content-type: application/json' -H 'x-user-id: attendee-1' -d '{}'
curl -s -X POST "http://localhost:3000/api/bookings/$REFERENCE/cancel" -H 'x-user-id: attendee-1'
```
