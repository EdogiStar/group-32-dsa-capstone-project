export function renderQRCode(container, value) {
  if (!container || typeof value !== 'string' || !value) return false
  if (typeof window.qrcode !== 'function') {
    container.textContent = 'QR image unavailable. Use the ticket code below.'
    return false
  }
  try {
    const qr = window.qrcode(0, 'M')
    qr.addData(value)
    qr.make()
    const image = document.createElement('img')
    image.alt = 'Signed ticket QR code'
    image.width = 180
    image.height = 180
    image.src = qr.createDataURL(5, 4)
    container.replaceChildren(image)
    return true
  } catch {
    container.textContent = 'This ticket code could not be encoded as a QR image.'
    return false
  }
}

window.renderQRCode = renderQRCode
