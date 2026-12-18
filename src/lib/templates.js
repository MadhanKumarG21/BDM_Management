export const COLUMN_TYPES = [
  { value: "text", label: "Text" },
  { value: "number", label: "Number" },
  { value: "currency", label: "Currency ₹" },
  { value: "date", label: "Date" },
  { value: "dropdown", label: "Dropdown" },
  { value: "phone", label: "Phone" },
]

export const CREATED_DATE_COLUMN_NAME = "Created Date"

export const INVALID_NAME_REGEX = /[:\\/?*[\]]/
const HEX_COLOR_REGEX = /^#[0-9a-f]{6}$/i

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

export function normalizeOptionColors(options, rawColors = {}) {
  if (!rawColors || typeof rawColors !== "object" || Array.isArray(rawColors)) return {}
  const allowedOptions = new Set((Array.isArray(options) ? options : []).map((option) => String(option)))
  return Object.entries(rawColors).reduce((colors, [option, color]) => {
    if (allowedOptions.has(option) && typeof color === "string" && HEX_COLOR_REGEX.test(color)) {
      Object.defineProperty(colors, option, {
        value: color,
        enumerable: true,
        configurable: true,
        writable: true,
      })
    }
    return colors
  }, {})
}

export function getOptionColor(optionColors, option) {
  const key = String(option)
  if (
    !optionColors ||
    typeof optionColors !== "object" ||
    !Object.prototype.hasOwnProperty.call(optionColors, key)
  ) return ""
  const color = optionColors[key]
  return typeof color === "string" && HEX_COLOR_REGEX.test(color) ? color : ""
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
  finance: {
    id: "finance",
    label: "Finance",
    description: "Invoices, installments and outstanding balances",
    accent: "amber",
    columns: [
      { name: "Invoice Number", type: "text", options: [] },
      { name: "Client", type: "text", options: [] },
      { name: "Project Name", type: "text", options: [] },
      { name: "Issue Date", type: "date", options: [] },
      { name: "Due Date", type: "date", options: [] },
      { name: "Total Amount", type: "currency", options: [] },
      { name: "Received Amount", type: "currency", options: [] },
      { name: "Received Date", type: "date", options: [] },
      { name: "Balance Amount", type: "currency", options: [], computed: true },
      { name: "Next Payment Date", type: "date", options: [] },
      {
        name: "Status",
        type: "dropdown",
        options: ["Draft", "Sent", "Partially Paid", "Paid", "Overdue"],
      },
      { name: "Notes", type: "text", options: [] },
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
  paymentHistory: {
    id: "paymentHistory",
    label: "Payment History",
    description: "Track installments and issue receipts",
    accent: "amber",
    columns: [
      { name: "Project Name", type: "text", options: [] },
      { name: "Amount", type: "currency", options: [] },
      { name: "Payment Date", type: "date", options: [] },
      {
        name: "Payment Method",
        type: "dropdown",
        options: ["Bank Transfer", "UPI", "Cash", "Card", "Cheque", "Other"],
      },
      { name: "Reference", type: "text", options: [] },
      { name: "Notes", type: "text", options: [] },
    ],
  },
  clients: {
    id: "clients",
    label: "Clients",
    description: "Contacts, companies and client status",
    accent: "indigo",
    columns: [
      { name: "Client Name", type: "text", options: [] },
      { name: "Company", type: "text", options: [] },
      { name: "Email", type: "text", options: [] },
      { name: "Phone", type: "phone", options: [] },
      { name: "Industry", type: "text", options: [] },
      { name: "Status", type: "dropdown", options: ["Prospect", "Active", "Inactive"] },
      { name: "Notes", type: "text", options: [] },
    ],
  },
  tasks: {
    id: "tasks",
    label: "Tasks",
    description: "Owners, priorities and due dates",
    accent: "teal",
    columns: [
      { name: "Task", type: "text", options: [] },
      { name: "Project Name", type: "text", options: [] },
      { name: "Assignee", type: "text", options: [] },
      { name: "Priority", type: "dropdown", options: ["Low", "Medium", "High", "Urgent"] },
      { name: "Status", type: "dropdown", options: ["To Do", "In Progress", "Blocked", "Done"] },
      { name: "Due Date", type: "date", options: [] },
      { name: "Notes", type: "text", options: [] },
    ],
  },
  invoices: {
    id: "invoices",
    label: "Invoices",
    description: "Issue dates, due dates and payment status",
    accent: "amber",
    columns: [
      { name: "Invoice Number", type: "text", options: [] },
      { name: "Client", type: "text", options: [] },
      { name: "Issue Date", type: "date", options: [] },
      { name: "Due Date", type: "date", options: [] },
      { name: "Amount", type: "currency", options: [] },
      { name: "Received Amount", type: "currency", options: [] },
      { name: "Balance Amount", type: "currency", options: [], computed: true },
      { name: "Status", type: "dropdown", options: ["Draft", "Sent", "Partially Paid", "Paid", "Overdue"] },
      { name: "Notes", type: "text", options: [] },
    ],
  },
  expenses: {
    id: "expenses",
    label: "Expenses",
    description: "Business spending by category and date",
    accent: "red",
    columns: [
      { name: "Expense", type: "text", options: [] },
      { name: "Category", type: "dropdown", options: ["Software", "Travel", "Marketing", "Office", "Other"] },
      { name: "Amount", type: "currency", options: [] },
      { name: "Date", type: "date", options: [] },
      { name: "Vendor", type: "text", options: [] },
      { name: "Payment Method", type: "dropdown", options: ["Bank Transfer", "UPI", "Cash", "Card", "Other"] },
      { name: "Notes", type: "text", options: [] },
    ],
  },
  vendors: {
    id: "vendors",
    label: "Vendors",
    description: "Supplier contacts and service details",
    accent: "teal",
    columns: [
      { name: "Vendor Name", type: "text", options: [] },
      { name: "Contact Person", type: "text", options: [] },
      { name: "Email", type: "text", options: [] },
      { name: "Phone", type: "phone", options: [] },
      { name: "Service", type: "text", options: [] },
      { name: "Status", type: "dropdown", options: ["Active", "On Hold", "Archived"] },
      { name: "Notes", type: "text", options: [] },
    ],
  },
  campaigns: {
    id: "campaigns",
    label: "Campaigns",
    description: "Channels, budgets and campaign status",
    accent: "indigo",
    columns: [
      { name: "Campaign Name", type: "text", options: [] },
      { name: "Channel", type: "dropdown", options: ["Google Ads", "Meta Ads", "Email", "Organic", "Referral", "Other"] },
      { name: "Start Date", type: "date", options: [] },
      { name: "End Date", type: "date", options: [] },
      { name: "Budget", type: "currency", options: [] },
      { name: "Status", type: "dropdown", options: ["Planned", "Active", "Paused", "Completed"] },
      { name: "Results", type: "text", options: [] },
    ],
  },
  contentCalendar: {
    id: "contentCalendar",
    label: "Content Calendar",
    description: "Plan, review and schedule content",
    accent: "teal",
    columns: [
      { name: "Content Title", type: "text", options: [] },
      { name: "Channel", type: "dropdown", options: ["Website", "Instagram", "Facebook", "LinkedIn", "YouTube", "Other"] },
      { name: "Publish Date", type: "date", options: [] },
      { name: "Owner", type: "text", options: [] },
      { name: "Status", type: "dropdown", options: ["Idea", "Draft", "In Review", "Scheduled", "Published"] },
      { name: "Content Link", type: "text", options: [] },
      { name: "Notes", type: "text", options: [] },
    ],
  },
  supportTickets: {
    id: "supportTickets",
    label: "Support Tickets",
    description: "Customer issues, owners and resolution status",
    accent: "red",
    columns: [
      { name: "Ticket Title", type: "text", options: [] },
      { name: "Client", type: "text", options: [] },
      { name: "Priority", type: "dropdown", options: ["Low", "Medium", "High", "Urgent"] },
      { name: "Status", type: "dropdown", options: ["New", "In Progress", "Waiting", "Resolved", "Closed"] },
      { name: "Created Date", type: "date", options: [] },
      { name: "Due Date", type: "date", options: [] },
      { name: "Assignee", type: "text", options: [] },
      { name: "Description", type: "text", options: [] },
    ],
  },
  contracts: {
    id: "contracts",
    label: "Contracts",
    description: "Agreements, values and renewal dates",
    accent: "amber",
    columns: [
      { name: "Contract Name", type: "text", options: [] },
      { name: "Client", type: "text", options: [] },
      { name: "Start Date", type: "date", options: [] },
      { name: "End Date", type: "date", options: [] },
      { name: "Value", type: "currency", options: [] },
      { name: "Renewal Date", type: "date", options: [] },
      { name: "Status", type: "dropdown", options: ["Draft", "Active", "Expired", "Terminated"] },
      { name: "Notes", type: "text", options: [] },
    ],
  },
  quotation: {
    id: "quotation",
    label: "Quotation",
    description: "Quotation name, created date & category",
    accent: "indigo",
    columns: [
      { name: "Quotation Name", type: "text", options: [] },
      { name: "Quotation Created Date", type: "date", options: [] },
      {
        name: "Category - Domain",
        type: "dropdown",
        options: ["Web-Android-iOS", "Marketing", "Website", "Web", "Android", "iOS"],
      },
    ],
  },
}

export function isComputedColumn(template, columnName) {
  if (["payments", "finance"].includes(template) && columnName === "Balance Amount") return true
  if (template === "projects" && columnName === "Duration of Work") return true
  return false
}

export function hasBalanceCalculation(columns = []) {
  const names = new Set(columns.map((column) => String(column.name || "").toLowerCase()))
  return (
    names.has("balance amount") &&
    names.has("received amount") &&
    (names.has("total amount") || names.has("amount"))
  )
}

export function calculateBalanceAmount(row, columns = []) {
  if (!hasBalanceCalculation(columns)) return null
  const amountColumn = columns.some((column) => column.name === "Total Amount")
    ? "Total Amount"
    : "Amount"
  if (String(row.Status || "").trim().toLowerCase() === "paid") return 0
  const total = Number(row[amountColumn]) || 0
  const received = Number(row["Received Amount"]) || 0
  return Math.max(0, total - received)
}

export function isComputedColumnForTable(template, columnName, columns = []) {
  return (
    isComputedColumn(template, columnName) ||
    (columnName === "Balance Amount" && hasBalanceCalculation(columns))
  )
}

export function applyComputedFields(row, columns = []) {
  const updated = { ...row }
  const balance = calculateBalanceAmount(updated, columns)
  if (balance !== null) updated["Balance Amount"] = balance
  return updated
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
