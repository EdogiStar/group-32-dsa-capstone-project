export function formatPrice(cents) { return `₦${new Intl.NumberFormat('en-NG').format(cents / 100)}` }
export function formatDate(date) { return new Intl.DateTimeFormat('en-NG', { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(date)) }
export function formatTime(date) { return new Intl.DateTimeFormat('en-NG', { hour: 'numeric', minute: '2-digit' }).format(new Date(date)) }
