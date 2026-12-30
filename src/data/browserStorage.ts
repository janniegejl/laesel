// What is kept in this browser only. The browser can refuse, for example in a private window. Then nothing is found
// the next time, and the one who asks has to be able to do without.

/** Null when there is nothing. */
export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** Null takes it away. False when the browser refused. */
export function store(key: string, value: string | null): boolean {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}
