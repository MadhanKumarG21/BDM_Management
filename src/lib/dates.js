export function normalizeDateValue(value) {
  if (!value) return ""
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return ""
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`
  }
  const text = String(value).trim()
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(text)
  if (!match) return text
  if (text.length > 10) {
    const date = new Date(text)
    if (!Number.isNaN(date.getTime())) {
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
    }
  }
  return match[1]
}

export function isValidBusinessDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""))
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (year < 1900 || year > 9999 || month < 1 || month > 12) return false
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export function todayDateString() {
  return normalizeDateValue(new Date())
}

export function displayDate(value) {
  const normalized = normalizeDateValue(value)
  if (!normalized) return "—"
  if (!isValidBusinessDate(normalized)) return String(value)
  const date = new Date(`${normalized}T00:00:00`)
  return Number.isNaN(date.getTime())
    ? String(value)
    : new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(date)
}

export function daysUntil(value) {
  const normalized = normalizeDateValue(value)
  if (!isValidBusinessDate(normalized)) return null
  const today = todayDateString()
  const difference = new Date(`${normalized}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()
  return Number.isNaN(difference) ? null : Math.ceil(difference / 86400000)
}

export function computeDurationText(startValue, endValue) {
  const startDate = normalizeDateValue(startValue)
  const endDate = normalizeDateValue(endValue)
  if (!isValidBusinessDate(startDate) || (endDate && !isValidBusinessDate(endDate))) return ""
  const start = new Date(`${startDate}T00:00:00`)
  const end = endDate ? new Date(`${endDate}T00:00:00`) : new Date()
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return ""
  const days = Math.max(0, Math.floor((end.getTime() - start.getTime()) / 86400000))
  const months = Math.floor(days / 30)
  const remainder = days % 30
  const readable = months
    ? `${months} month${months === 1 ? "" : "s"}${remainder ? ` ${remainder} day${remainder === 1 ? "" : "s"}` : ""}`
    : `${days} day${days === 1 ? "" : "s"}`
  return endDate ? readable : `${readable} so far`
}
