export const OPTION_TONES = {
  // Projects Status
  "In Progress": "indigo",
  Completed: "teal",
  Canceled: "red",
  Paused: "amber",
  Abandoned: "slate",
  Stopped: "slate",
  // Leads Stage
  New: "slate",
  Contacted: "indigo-light",
  "Proposal Sent": "indigo",
  Negotiation: "amber",
  Won: "teal",
  Lost: "red",
  // Payment status
  "Fully paid": "teal",
  "Fully Paid": "teal",
  "Has balance": "indigo",
  "Has Balance": "indigo",
  "Due soon": "amber",
  "Due Soon": "amber",
  Overdue: "red",
  Draft: "slate",
  Sent: "indigo",
  "Partially Paid": "amber",
  Paid: "teal",
  // Leads Source
  Referral: "teal",
  WhatsApp: "teal",
  Instagram: "indigo",
  Website: "indigo",
  "Cold Call": "amber",
  Other: "slate",
}

const FALLBACK_TONES = ["indigo", "teal", "amber", "slate"]

export function getOptionTone(value, fallbackIndex = 0) {
  if (OPTION_TONES[value]) return OPTION_TONES[value]
  if (!value) return "slate"
  let hash = 0
  const str = String(value)
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0
  }
  return FALLBACK_TONES[Math.abs(hash + fallbackIndex) % FALLBACK_TONES.length]
}

export const TABLE_ACCENTS = [
  { id: "indigo", label: "Indigo" },
  { id: "teal", label: "Teal" },
  { id: "amber", label: "Amber" },
]

export function getTableAccent(template, index = 0) {
  if (template === "payments" || template === "finance") return "amber"
  if (template === "projects") return "teal"
  if (template === "leads") return "indigo"
  return TABLE_ACCENTS[index % TABLE_ACCENTS.length].id
}
