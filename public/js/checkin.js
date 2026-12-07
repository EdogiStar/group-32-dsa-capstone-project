import { checkInTicket, listStaffEvents } from '../api.js';
import { clearSession, requireSession } from '../session.js';
import { el } from '../ui.js';

const session = requireSession('staff');
const status = document.querySelector('#status');
const error = document.querySelector('#error');
const eventSelect = document.querySelector('#event');
const codeInput = document.querySelector('#ticket-code');
const result = document.querySelector('#result');
const video = document.querySelector('#camera');
const startButton = document.querySelector('#start-camera');
const stopButton = document.querySelector('#stop-camera');
const submitButton = document.querySelector('#check-in');
let stream;
let scanning = false;

if (session) loadEvents();

async function loadEvents() {
  try {
    const events = await listStaffEvents();
    for (const event of events) {
      eventSelect.append(el('option', { value: event.id, textContent: `${event.title} · ${event.city}` }));
    }
    status.textContent = events.length ? 'Select an event assigned to you.' : 'You have no assigned events yet.';
  } catch (requestError) {
    if (requestError.status === 401) {
      clearSession();
      location.href = '/login.html';
      return;
    }
    error.textContent = requestError.message;
  }
}

submitButton.addEventListener('click', submitCode);

async function submitCode() {
  error.textContent = '';
  result.replaceChildren();
  const token = codeInput.value.trim();
  const eventId = eventSelect.value;
  if (!eventId || !token) {
    error.textContent = 'Choose an event and enter or scan a ticket code.';
    return;
  }
  submitButton.disabled = true;
  try {
    const checkedIn = await checkInTicket(token, eventId);
    result.append(el('p', {
      className: 'status',
      textContent: `${checkedIn.message} Reference: ${checkedIn.bookingReference}. Time: ${checkedIn.checkedInAt}`,
    }));
    codeInput.value = '';
  } catch (requestError) {
    error.textContent = requestError.message;
  } finally {
    submitButton.disabled = false;
  }
}

startButton.addEventListener('click', startScanner);
stopButton.addEventListener('click', stopScanner);

async function startScanner() {
  error.textContent = '';
  if (!('BarcodeDetector' in window)) {
    error.textContent = 'This browser does not support QR camera scanning. Paste the ticket code instead.';
    return;
  }
  try {
    const detector = new BarcodeDetector({ formats: ['qr_code'] });
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    video.srcObject = stream;
    video.hidden = false;
    await video.play();
    scanning = true;
    startButton.disabled = true;
    stopButton.disabled = false;
    const scan = async () => {
      if (!scanning) return;
      try {
        const codes = await detector.detect(video);
        if (codes.length && codes[0].rawValue) {
          codeInput.value = codes[0].rawValue;
          stopScanner();
          await submitCode();
          return;
        }
      } catch {
        // Continue scanning after a transient frame error.
      }
      requestAnimationFrame(scan);
    };
    requestAnimationFrame(scan);
  } catch {
    error.textContent = 'Camera access failed. Check browser permissions or paste the ticket code.';
    stopScanner();
  }
}

function stopScanner() {
  scanning = false;
  if (stream) stream.getTracks().forEach((track) => track.stop());
  stream = null;
  video.srcObject = null;
  video.hidden = true;
  startButton.disabled = false;
  stopButton.disabled = true;
}

window.addEventListener('beforeunload', stopScanner);
