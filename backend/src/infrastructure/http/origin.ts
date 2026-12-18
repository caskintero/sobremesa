export function originAllowed(header: string | undefined, secret: string): boolean {
  if (!secret) return true
  return header === secret
}
