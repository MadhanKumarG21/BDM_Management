const LOCK_CONFIG_STORAGE_KEY = "bdm-tracker.module-locks.v1"
const LOCK_SESSION_STORAGE_KEY = "bdm-tracker.module-session.v1"

// SHA-256 digests for the standard lock credentials
const STANDARD_EMAIL_HASH =
  "5a4e2d786035c2b24b28ecd04dc213414e7a909ac09a1c0cac06a9dc8970d41e"
const STANDARD_PASSWORD_HASH =
  "69560bc8e10a48c9bb12e2f72008e2504ba3909e7533cd3de88517c640ba6c67"

export function makeTableLockKey(domain, table) {
  return `${domain}::${table}`
}

export function normalizeLockConfig(raw) {
  const domains = Array.isArray(raw?.domains)
    ? [...new Set(raw.domains.filter((item) => typeof item === "string" && item.trim()))]
    : []
  const tables = Array.isArray(raw?.tables)
    ? [...new Set(raw.tables.filter((item) => typeof item === "string" && item.includes("::")))]
    : []
  return { domains, tables }
}

export function loadLockConfig() {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return { domains: [], tables: [] }
    }
    const raw = window.localStorage.getItem(LOCK_CONFIG_STORAGE_KEY)
    if (!raw) return { domains: [], tables: [] }
    return normalizeLockConfig(JSON.parse(raw))
  } catch {
    return { domains: [], tables: [] }
  }
}

export function saveLockConfig(config) {
  const normalized = normalizeLockConfig(config)
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(LOCK_CONFIG_STORAGE_KEY, JSON.stringify(normalized))
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  return normalized
}

export function getSessionUnlockToken() {
  try {
    if (typeof window === "undefined" || !window.sessionStorage) return ""
    return window.sessionStorage.getItem(LOCK_SESSION_STORAGE_KEY) || ""
  } catch {
    return ""
  }
}

export function setSessionUnlockToken(token) {
  try {
    if (typeof window === "undefined" || !window.sessionStorage) return
    const normalized = typeof token === "string" ? token.trim() : ""
    if (normalized) {
      window.sessionStorage.setItem(LOCK_SESSION_STORAGE_KEY, normalized)
    } else {
      window.sessionStorage.removeItem(LOCK_SESSION_STORAGE_KEY)
    }
  } catch {
    // Ignore storage errors
  }
}

export function isSessionUnlocked() {
  return Boolean(getSessionUnlockToken())
}

export function setSessionUnlocked(unlocked) {
  if (unlocked) {
    if (!getSessionUnlockToken()) {
      setSessionUnlockToken("unlocked")
    }
  } else {
    setSessionUnlockToken("")
  }
}

export function isDomainLocked(config, domain) {
  if (!domain) return false
  return Array.isArray(config?.domains) && config.domains.includes(domain)
}

export function isTableLocked(config, domain, table) {
  if (!domain || !table) return false
  if (isDomainLocked(config, domain)) return true
  return Array.isArray(config?.tables) && config.tables.includes(makeTableLockKey(domain, table))
}

export function hasAnyLocks(config) {
  return (config?.domains?.length || 0) > 0 || (config?.tables?.length || 0) > 0
}

async function sha256Hex(value) {
  const bytes = new TextEncoder().encode(value)
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("")
}

/**
 * Verifies the provided email and password against the standard lock credentials.
 */
export async function verifyCredentials(email, password) {
  if (typeof email !== "string" || typeof password !== "string") return false
  const normalizedEmail = email.trim().toLowerCase()
  if (!normalizedEmail || !password) return false
  const [emailHash, passwordHash] = await Promise.all([
    sha256Hex(normalizedEmail),
    sha256Hex(password),
  ])
  return emailHash === STANDARD_EMAIL_HASH && passwordHash === STANDARD_PASSWORD_HASH
}
