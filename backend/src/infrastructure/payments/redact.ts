export function redactText(text: string, extra: string[] = []): string {
  let output = text.replace(/\b\d{13,19}\b/g, '[redacted]')
  for (const value of extra) {
    const token = value.trim()
    if (token.length >= 8) output = output.split(token).join('[redacted]')
  }
  return output.slice(0, 300)
}

export function providerMessage(body: unknown, status: number, extra: string[] = []): string {
  if (!body || typeof body !== 'object') return `Payment provider responded ${status}`
  const error = (body as { error?: unknown }).error
  if (typeof error === 'string') return redactText(error, extra)
  if (error && typeof error === 'object') {
    const reason = (error as { reason?: unknown }).reason
    if (typeof reason === 'string' && reason.trim()) return redactText(reason, extra)
    const messages = (error as { messages?: unknown }).messages
    if (messages && typeof messages === 'object') {
      const text = Object.entries(messages as Record<string, unknown>)
        .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(', ') : String(value)}`)
        .join('; ')
      if (text) return redactText(text, extra)
    }
  }
  return `Payment provider responded ${status}`
}
