import { useEffect, useRef } from 'react'

export function TicketQr({ token }) {
  const container = useRef(null)

  useEffect(() => {
    if (container.current && typeof window.renderQRCode === 'function') {
      window.renderQRCode(container.current, token)
    }
  }, [token])

  return <div className="ticket-qr" ref={container} aria-label="Ticket QR code" />
}
