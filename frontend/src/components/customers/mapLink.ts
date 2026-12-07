// Same rules as the backend (app/schemas/customer.py): accept a Google Maps
// link or GPS numbers "lat, lng". Returns the link to put in the QR code,
// or null when the text is empty / not valid.

const LAT_LNG = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/

const MAP_HOSTS = ['google.com', 'google.com.kh', 'goo.gl', 'maps.app.goo.gl', 'maps.google.com']

export function mapLinkFrom(text: string | null | undefined): string | null {
  const value = (text ?? '').trim()
  if (!value) return null

  const match = value.match(LAT_LNG)
  if (match) {
    const lat = Number(match[1])
    const lng = Number(match[2])
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
    return `https://www.google.com/maps?q=${lat},${lng}`
  }

  try {
    const url = new URL(value)
    const host = url.hostname.toLowerCase()
    const okHost = MAP_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))
    if ((url.protocol === 'https:' || url.protocol === 'http:') && okHost) return value
  } catch {
    // not a URL
  }
  return null
}
