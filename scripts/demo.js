import { addTier, bookTickets, cancelBooking, createEvent, createStore, findBookingByReference, joinWaitlist } from '../src/domain/inventory.js';
import { DomainError } from '../src/domain/errors.js';

const store = createStore();
const event = createEvent(store, { name: 'Summer Sounds', date: '2027-07-17' });
const tier = addTier(store, event.id, { name: 'General admission', priceCents: 2500, capacity: 3 });

const ada = bookTickets(store, { eventId: event.id, tierId: tier.id, customerName: 'Ada', quantity: 2 });
console.log(`Ada booked ${ada.quantity} of ${tier.capacity} seats (${ada.reference}).`);

try {
  bookTickets(store, { eventId: event.id, tierId: tier.id, customerName: 'Bayo', quantity: 2 });
} catch (error) {
  if (!(error instanceof DomainError)) throw error;
  console.log(`Bayo was refused: ${error.code} (${error.message}).`);
}

const chi = bookTickets(store, { eventId: event.id, tierId: tier.id, customerName: 'Chi', quantity: 1 });
console.log(`The event is sold out after ${chi.customerName}'s booking.`);
const dapo = joinWaitlist(store, { eventId: event.id, tierId: tier.id, customerName: 'Dapo', quantity: 1 });
const ese = joinWaitlist(store, { eventId: event.id, tierId: tier.id, customerName: 'Ese', quantity: 1 });
console.log(`${dapo.customerName} and ${ese.customerName} joined the waitlist.`);
console.log(`Found booking ${findBookingByReference(store, ada.reference).reference} for ${ada.customerName}.`);
cancelBooking(store, ada.reference);
console.log(`Ada cancelled. The next person in line is ${store.waitlists.get(tier.id).peek().customerName}.`);
