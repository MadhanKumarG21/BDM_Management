export const COLUMN_TYPES = [
  { value: "text", label: "Text" },
  { value: "number", label: "Number" },
  { value: "currency", label: "Currency ₹" },
  { value: "date", label: "Date" },
  { value: "dropdown", label: "Dropdown" },
  { value: "phone", label: "Phone" },
]

export const INVALID_NAME_REGEX = /[:\\/?*[\]]/

export function validateName(raw, label, existingNames = [], maxLen = 0) {
  const trimmed = String(raw || "").trim()
  if (!trimmed) return `${label} is required.`
  if (maxLen && trimmed.length > maxLen) return `${label} must be at most ${maxLen} characters.`
  if (INVALID_NAME_REGEX.test(trimmed)) return `${label} cannot contain : \\ / ? * [ ]`
  if (trimmed.toLowerCase() === "id") return `"ID" is reserved and added automatically.`
  if (existingNames.some((n) => n.trim().toLowerCase() === trimmed.toLowerCase())) {
    return `${label} "${trimmed}" already exists.`
  }
  return ""
}

export const TEMPLATES = {
  blank: {
    id: "blank",
    label: "Blank",
    description: "Design your own custom columns",
    accent: "indigo",
    columns: [
      { name: "Title", type: "text", options: [] },
    ],
  },
  payments: {
    id: "payments",
    label: "Payments",
    description: "Invoices, received & balance ₹",
    accent: "amber",
    columns: [
      { name: "Project Name", type: "text", options: [] },
      { name: "Total Amount", type: "currency", options: [] },
      { name: "Received Amount", type: "currency", options: [] },
      { name: "Received Date", type: "date", options: [] },
      { name: "Balance Amount", type: "currency", options: [], computed: true },
      { name: "Next Payment Date", type: "date", options: [] },
    ],
  },
  projects: {
    id: "projects",
    label: "Projects",
    description: "Status badges, dates & duration",
    accent: "teal",
    columns: [
      { name: "Project Name", type: "text", options: [] },
      {
        name: "Status",
        type: "dropdown",
        options: ["In Progress", "Completed", "Canceled", "Paused", "Abandoned", "Stopped"],
      },
      { name: "Start Date", type: "date", options: [] },
      { name: "End Date", type: "date", options: [] },
      { name: "Duration of Work", type: "text", options: [], computed: true },
    ],
  },
  leads: {
    id: "leads",
    label: "Leads",
    description: "Pipeline stages & follow-up dates",
    accent: "indigo",
    columns: [
      { name: "Lead Name", type: "text", options: [] },
      { name: "Phone", type: "phone", options: [] },
      {
        name: "Source",
        type: "dropdown",
        options: ["Referral", "WhatsApp", "Instagram", "Website", "Cold Call", "Other"],
      },
      { name: "Requirement", type: "text", options: [] },
      {
        name: "Stage",
        type: "dropdown",
        options: ["New", "Contacted", "Proposal Sent", "Negotiation", "Won", "Lost"],
      },
      { name: "Follow-up Date", type: "date", options: [] },
      { name: "Notes", type: "text", options: [] },
    ],
  },
}

export function isComputedColumn(template, columnName) {
  if (template === "payments" && columnName === "Balance Amount") return true
  if (template === "projects" && columnName === "Duration of Work") return true
  return false
}

export function formatINR(value) {
  if (value === "" || value === null || value === undefined) return "—"
  const num = Number(value)
  if (!Number.isFinite(num)) return "—"
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(num)
}

export function formatNumberIN(value) {
  if (value === "" || value === null || value === undefined) return "—"
  const num = Number(value)
  if (!Number.isFinite(num)) return String(value)
  return new Intl.NumberFormat("en-IN").format(num)
}
