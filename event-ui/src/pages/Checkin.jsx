import { useEffect, useRef, useState } from 'react'
import { checkInTicket, listStaffEvents } from '../services/api'

export function Checkin() {
  const [events, setEvents] = useState([])
  const [eventId, setEventId] = useState('')
  const [token, setToken] = useState('')
  const [status, setStatus] = useState('Loading assigned events…')
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [scanning, setScanning] = useState(false)
  const video = useRef(null)
  const stream = useRef(null)
  const frame = useRef(null)

  useEffect(() => {
    let active = true
    listStaffEvents().then((items) => {
      if (!active) return
      setEvents(items)
      setStatus(items.length ? 'Select an assigned event, then scan a ticket.' : 'You have no assigned events yet.')
    }).catch((requestError) => active && setError(requestError.message))
    return () => {
      active = false
      stopScanner()
    }
  }, [])

  async function submitCode(value = token) {
    setError('')
    setResult(null)
    const code = value.trim()
    if (!eventId || !code) {
      setError('Choose an event and enter or scan a ticket code.')
      return
    }
    if (!code.includes('.')) {
      setError('Enter the signed ticket code, not the booking reference. Open the attendee ticket and choose “Show ticket code”.')
      return
    }
    setLoading(true)
    try {
      setResult(await checkInTicket(code, eventId))
      setToken('')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }

  async function startScanner() {
    setError('')
    if (!('BarcodeDetector' in window)) {
      setError('Camera scanning is not supported here. Paste the signed ticket code instead.')
      return
    }
    try {
      const detector = new BarcodeDetector({ formats: ['qr_code'] })
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      video.current.srcObject = stream.current
      setScanning(true)
      await video.current.play()
      const scan = async () => {
        if (!stream.current) return
        try {
          const codes = await detector.detect(video.current)
          if (codes[0]?.rawValue) {
            setToken(codes[0].rawValue)
            stopScanner()
            await submitCode(codes[0].rawValue)
            return
          }
        } catch {
          // Continue after transient camera-frame errors.
        }
        frame.current = requestAnimationFrame(scan)
      }
      frame.current = requestAnimationFrame(scan)
    } catch {
      setError('Camera access failed. Check browser permissions or paste the ticket code.')
      stopScanner()
    }
  }

  function stopScanner() {
    if (frame.current) cancelAnimationFrame(frame.current)
    stream.current?.getTracks().forEach((track) => track.stop())
    stream.current = null
    if (video.current) video.current.srcObject = null
    setScanning(false)
  }

  return <section className="container content-page checkin-page">
    <p className="eyebrow">Staff access</p>
    <h1>Check in guests.</h1>
    <p className="muted">Only tickets assigned to your selected event can be admitted.</p>
    {status && <p className="status-text" role="status">{status}</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <form className="checkin-card" onSubmit={(event) => { event.preventDefault(); submitCode() }}>
      <label>Event<select required value={eventId} onChange={(event) => setEventId(event.target.value)}><option value="">Choose an assigned event</option>{events.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.city}</option>)}</select></label>
      <div className="scanner-actions"><button type="button" className="secondary-button" onClick={startScanner} disabled={scanning || loading}>Start camera scanner</button><button type="button" className="secondary-button" onClick={stopScanner} disabled={!scanning}>Stop scanner</button></div>
      <video ref={video} className="checkin-camera" playsInline muted hidden={!scanning} aria-label="Ticket QR camera scanner" />
      <label>Signed ticket code<textarea rows="4" required value={token} onChange={(event) => setToken(event.target.value)} autoComplete="off" placeholder="Paste the signed code from the attendee’s ticket" /></label>
      <button className="primary-button" disabled={loading}>{loading ? 'Checking…' : 'Check in attendee'} <span>→</span></button>
    </form>
    {result && <section className="checkin-result" role="status"><p className="eyebrow">Admitted</p><h2>{result.message}</h2><p>Reference <strong>{result.bookingReference}</strong></p><p>Checked in at {new Date(result.checkedInAt).toLocaleString('en-NG')}</p></section>}
  </section>
}
