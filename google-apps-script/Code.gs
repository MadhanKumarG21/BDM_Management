// BDM Tracker — Google Apps Script Web App (Dynamic Domains & Tables)
// Set Script Property SPREADSHEET_ID to the target spreadsheet ID before deploying.
// Optional: Set Script Property API_KEY to require ?key=... / { key } authentication.
// For daily emails, set REMINDER_EMAILS and run installDailyReminderTrigger once.

const META_SHEET_NAME = "_BDM_META";
const ACTIVITY_SHEET_NAME = "_BDM_ACTIVITY";
const LOCKS_SHEET_NAME = "_BDM_LOCKS";
const CREATED_DATE_COLUMN_NAME = "Created Date";
const INVALID_NAME_REGEX = /[:\\/?*\[\]]/;
const STANDARD_EMAIL_HASH = "5a4e2d786035c2b24b28ecd04dc213414e7a909ac09a1c0cac06a9dc8970d41e";
const STANDARD_PASSWORD_HASH = "69560bc8e10a48c9bb12e2f72008e2504ba3909e7533cd3de88517c640ba6c67";
const UNLOCK_TOKEN_TTL_SECONDS = 21600;

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    checkApiKey_(params.key);
    const action = String(params.action || "meta");

    if (action === "meta") {
      return json(getMeta_());
    }

    if (action === "locks") {
      return json(getLockConfig_());
    }

    if (action === "rows") {
      const sheetName = String(params.sheet || "");
      if (
        !sheetName ||
        sheetName === META_SHEET_NAME ||
        sheetName === ACTIVITY_SHEET_NAME ||
        sheetName === LOCKS_SHEET_NAME
      ) {
        return json({ error: "Invalid sheet parameter" });
      }
      const ss = getSpreadsheet_();
      const lockConfig = getLockConfig_(ss);
      requireUnlockedIfLocked_(isSheetLocked_(ss, lockConfig, sheetName), params.token);
      return json({ rows: getSheetRows_(sheetName) });
    }

    if (action === "activity") {
      return json({ entries: getActivityLog_(params.token) });
    }

    if (action === "reminders") {
      return json({ reminders: getReminders_(params.token) });
    }

    return json({ error: "Unknown action: " + action });
  } catch (error) {
    return json({ error: String(error.message || error) });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse((e.postData && e.postData.contents) || "{}");
    checkApiKey_(body.key);
    const action = String(body.action || "");

    if (action === "unlock") {
      return json(issueUnlockToken_(body.email, body.password));
    }

    const ss = getSpreadsheet_();
    const lockConfig = getLockConfig_(ss);

    let result;
    switch (action) {
      case "saveLocks": {
        const hasExistingLocks = lockConfig.domains.length > 0 || lockConfig.tables.length > 0;
        requireUnlockedIfLocked_(hasExistingLocks, body.token);
        result = saveLockConfig_(body.config);
        break;
      }
      case "createDomain":
        result = createDomain_(body.domain);
        break;
      case "deleteDomain":
        requireUnlockedIfLocked_(isTargetLocked_(lockConfig, body.domain, ""), body.token);
        result = deleteDomain_(body.domain);
        break;
      case "createTable":
        requireUnlockedIfLocked_(isTargetLocked_(lockConfig, body.domain, body.table), body.token);
        result = createTable_(body.domain, body.table, body.template, body.columns);
        break;
      case "deleteTable":
        requireUnlockedIfLocked_(isTargetLocked_(lockConfig, body.domain, body.table), body.token);
        result = deleteTable_(body.domain, body.table);
        break;
      case "addColumn":
        requireUnlockedIfLocked_(isTargetLocked_(lockConfig, body.domain, body.table), body.token);
        result = addColumn_(body.domain, body.table, body.column);
        break;
      case "updateColumn":
        requireUnlockedIfLocked_(isTargetLocked_(lockConfig, body.domain, body.table), body.token);
        result = updateColumn_(
          body.domain,
          body.table,
          body.columnName,
          body.name,
          body.type,
          body.options,
          body.optionColors,
          body.renames,
        );
        break;
      case "deleteColumn":
        requireUnlockedIfLocked_(isTargetLocked_(lockConfig, body.domain, body.table), body.token);
        result = deleteColumn_(body.domain, body.table, body.columnName);
        break;
      case "updateDropdownOptions":
        requireUnlockedIfLocked_(isTargetLocked_(lockConfig, body.domain, body.table), body.token);
        result = updateDropdownOptions_(
          body.domain,
          body.table,
          body.columnName,
          body.options,
          body.renames,
        );
        break;
      case "ensureCreationDates":
        result = ensureCreationDates_();
        break;
      case "add":
        requireUnlockedIfLocked_(isSheetLocked_(ss, lockConfig, body.sheet), body.token);
        result = addRow_(body.sheet, body.data);
        break;
      case "bulkAdd":
        requireUnlockedIfLocked_(isSheetLocked_(ss, lockConfig, body.sheet), body.token);
        result = bulkAddRows_(body.sheet, body.rows);
        break;
      case "update":
        requireUnlockedIfLocked_(isSheetLocked_(ss, lockConfig, body.sheet), body.token);
        result = updateRow_(body.sheet, body.id, body.data);
        break;
      case "delete":
        requireUnlockedIfLocked_(isSheetLocked_(ss, lockConfig, body.sheet), body.token);
        result = deleteRow_(body.sheet, body.id);
        break;
      default:
        throw new Error("Invalid action: " + action);
    }

    try {
      if (action !== "ensureCreationDates") recordActivity_(action, body, result);
    } catch (activityError) {
      result.activityWarning =
        "Data was saved, but activity history could not be recorded: " +
        String(activityError.message || activityError);
    }
    return json(result);
  } catch (error) {
    return json({ error: String(error.message || error) });
  }
}

function checkApiKey_(providedKey) {
  const expectedKey = PropertiesService.getScriptProperties().getProperty("API_KEY");
  if (expectedKey && String(providedKey || "") !== String(expectedKey)) {
    throw new Error("Unauthorized: invalid API key");
  }
}

function getSpreadsheet_() {
  const id = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  if (!id) throw new Error("Set SPREADSHEET_ID in Apps Script project settings");
  return SpreadsheetApp.openById(id);
}

function getOrCreateMetaSheet_(ss) {
  let meta = ss.getSheetByName(META_SHEET_NAME);
  if (!meta) {
    meta = ss.insertSheet(META_SHEET_NAME);
    meta.appendRow(["domain", "table", "sheetName", "template", "columns", "createdDate"]);
    try {
      meta.hideSheet();
    } catch (_) {}
  } else if (meta.getRange(1, 6).getDisplayValue() !== "createdDate") {
    meta.getRange(1, 6).setValue("createdDate");
  }
  return meta;
}

function todayDate_(ss) {
  return Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), "yyyy-MM-dd");
}

function validateName_(name, label, maxLen) {
  const trimmed = String(name || "").trim();
  if (!trimmed) throw new Error(label + " is required");
  if (maxLen && trimmed.length > maxLen) {
    throw new Error(label + " must be at most " + maxLen + " characters");
  }
  if (INVALID_NAME_REGEX.test(trimmed)) {
    throw new Error(label + " cannot contain : \\ / ? * [ ]");
  }
  return trimmed;
}

function readMetaRecords_(ss) {
  const meta = ss.getSheetByName(META_SHEET_NAME);
  if (!meta || meta.getLastRow() < 2) return [];
  const values = meta.getDataRange().getValues();
  const records = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const domain = String(row[0] || "").trim();
    if (!domain) continue;
    const table = String(row[1] || "").trim();
    const sheetName = String(row[2] || "").trim();
    const template = String(row[3] || "blank").trim() || "blank";
    let columns = [];
    try {
      columns = row[4] ? JSON.parse(String(row[4])) : [];
    } catch (_) {
      columns = [];
    }
    records.push({
      rowIndex: i + 1,
      domain: domain,
      table: table,
      sheetName: sheetName,
      template: template,
      columns: Array.isArray(columns) ? columns : [],
      createdDate: String(row[5] || "").slice(0, 10),
    });
  }
  return records;
}

function getMeta_() {
  const ss = getSpreadsheet_();
  const records = readMetaRecords_(ss);
  return records.map(r => ({
    domain: r.domain,
    table: r.table,
    sheetName: r.sheetName,
    template: r.template,
    columns: r.columns,
    createdDate: r.createdDate,
  }));
}

function sha256Hex_(value) {
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(value || ""),
    Utilities.Charset.UTF_8,
  );
  return bytes
    .map(b => {
      const unsigned = b < 0 ? b + 256 : b;
      return (unsigned < 16 ? "0" : "") + unsigned.toString(16);
    })
    .join("");
}

function issueUnlockToken_(email, password) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const rawPassword = String(password || "");
  if (
    !normalizedEmail ||
    !rawPassword ||
    sha256Hex_(normalizedEmail) !== STANDARD_EMAIL_HASH ||
    sha256Hex_(rawPassword) !== STANDARD_PASSWORD_HASH
  ) {
    throw new Error("Invalid email or password.");
  }
  const token = Utilities.getUuid() + "-" + Utilities.getUuid().replace(/-/g, "");
  CacheService.getScriptCache().put("bdm_unlock_" + token, "1", UNLOCK_TOKEN_TTL_SECONDS);
  return { ok: true, token: token };
}

function isUnlockTokenValid_(token) {
  const normalized = String(token || "").trim();
  if (!normalized) return false;
  return CacheService.getScriptCache().get("bdm_unlock_" + normalized) === "1";
}

function normalizeLockConfig_(raw) {
  const domainSet = {};
  const domains = [];
  if (raw && Array.isArray(raw.domains)) {
    raw.domains.forEach(item => {
      const value = typeof item === "string" ? item.trim() : "";
      if (value && !domainSet[value]) {
        domainSet[value] = true;
        domains.push(value);
      }
    });
  }
  const tableSet = {};
  const tables = [];
  if (raw && Array.isArray(raw.tables)) {
    raw.tables.forEach(item => {
      const value = typeof item === "string" ? item.trim() : "";
      if (value && value.indexOf("::") >= 0 && !tableSet[value]) {
        tableSet[value] = true;
        tables.push(value);
      }
    });
  }
  return { domains: domains, tables: tables };
}

function getLockConfig_(existingSpreadsheet) {
  const ss = existingSpreadsheet || getSpreadsheet_();
  const sheet = ss.getSheetByName(LOCKS_SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) {
    return { domains: [], tables: [] };
  }
  try {
    const rawJson = String(sheet.getRange(2, 1).getValue() || "");
    if (!rawJson) return { domains: [], tables: [] };
    return normalizeLockConfig_(JSON.parse(rawJson));
  } catch (_) {
    return { domains: [], tables: [] };
  }
}

function saveLockConfig_(rawConfig) {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(LOCKS_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(LOCKS_SHEET_NAME);
    sheet.appendRow(["config"]);
    try {
      sheet.hideSheet();
    } catch (_) {}
  }
  const normalized = normalizeLockConfig_(rawConfig);
  sheet.getRange(2, 1).setValue(JSON.stringify(normalized));
  return { ok: true, config: normalized };
}

function isTargetLocked_(config, domain, table) {
  const d = String(domain || "").trim();
  const t = String(table || "").trim();
  if (!d) return false;
  if (config.domains.indexOf(d) >= 0) return true;
  if (!t) return false;
  return config.tables.indexOf(d + "::" + t) >= 0;
}

function isSheetLocked_(ss, config, sheetName) {
  const targetSheet = String(sheetName || "").trim();
  if (!targetSheet) return false;
  const record = readMetaRecords_(ss).find(item => item.sheetName === targetSheet);
  if (record) {
    return isTargetLocked_(config, record.domain, record.table);
  }
  return config.domains.some(domain => targetSheet.indexOf(domain + " - ") === 0);
}

function requireUnlockedIfLocked_(locked, token) {
  if (locked && !isUnlockTokenValid_(token)) {
    throw new Error("Locked: sign in to access this module");
  }
}

function getOrCreateActivitySheet_(ss) {
  let sheet = ss.getSheetByName(ACTIVITY_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(ACTIVITY_SHEET_NAME);
    sheet.appendRow(["timestamp", "actor", "action", "domain", "table", "recordId", "details"]);
    try {
      sheet.hideSheet();
    } catch (_) {}
  }
  return sheet;
}

function recordActivity_(action, body, result) {
  const ss = getSpreadsheet_();
  const sheet = getOrCreateActivitySheet_(ss);
  const record = readMetaRecords_(ss).find(item => item.sheetName && item.sheetName === body.sheet);
  const labels = {
    createDomain: "Created domain",
    deleteDomain: "Deleted domain",
    createTable: "Created table",
    deleteTable: "Deleted table",
    addColumn: "Added column",
    updateColumn: "Updated column",
    deleteColumn: "Deleted column",
    updateDropdownOptions: "Updated dropdown options",
    add: "Added row",
    bulkAdd: "Imported rows",
    update: "Updated row",
    delete: "Deleted row",
  };
  let details = labels[action] || action;
  if (action === "addColumn") details = "Added column " + String(body.column && body.column.name || "");
  if (action === "deleteColumn") details = "Deleted column " + String(body.columnName || "");
  if (action === "updateColumn") details = "Updated column " + String(body.columnName || "");
  if (action === "updateDropdownOptions") {
    details = "Updated dropdown options for " + String(body.columnName || "");
  }
  if (action === "bulkAdd") {
    const count = Array.isArray(body.rows) ? body.rows.length : 0;
    details = "Imported " + count + (count === 1 ? " row" : " rows");
  }

  sheet.appendRow([
    new Date(),
    Session.getActiveUser().getEmail() || "Single user",
    action,
    String(body.domain || (record && record.domain) || ""),
    String(body.table || (record && record.table) || ""),
    String((result && result.id) || body.id || ""),
    details,
  ]);
}

function getActivityLog_(token) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(ACTIVITY_SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const lockConfig = getLockConfig_(ss);
  const unlocked = isUnlockTokenValid_(token);
  const timeZone = ss.getSpreadsheetTimeZone();
  const values = sheet.getDataRange().getValues().slice(1).slice(-100).reverse();
  const entries = [];
  values.forEach((row, index) => {
    const domain = String(row[3] || "");
    const table = String(row[4] || "");
    if (!unlocked && isTargetLocked_(lockConfig, domain, table)) return;
    entries.push({
      id: String(sheet.getLastRow() - index),
      timestamp: row[0] instanceof Date
        ? Utilities.formatDate(row[0], timeZone, "yyyy-MM-dd'T'HH:mm:ss")
        : String(row[0] || ""),
      actor: String(row[1] || "Single user"),
      action: String(row[2] || ""),
      domain: domain,
      table: table,
      recordId: String(row[5] || ""),
      details: String(row[6] || ""),
    });
  });
  return entries;
}

function getReminders_(token) {
  const ss = getSpreadsheet_();
  const lockConfig = getLockConfig_(ss);
  const unlocked = isUnlockTokenValid_(token);
  const timeZone = ss.getSpreadsheetTimeZone();
  const today = Utilities.formatDate(new Date(), timeZone, "yyyy-MM-dd");
  const reminders = [];
  readMetaRecords_(ss).forEach(record => {
    if (!record.sheetName || !["leads", "payments", "finance"].includes(record.template)) return;
    if (!unlocked && isTargetLocked_(lockConfig, record.domain, record.table)) return;
    getSheetRows_(record.sheetName).forEach(row => {
      let dueDate = "";
      let subject = "";
      let kind = "";
      let amount = 0;
      if (record.template === "leads") {
        dueDate = String(row["Follow-up Date"] || "").slice(0, 10);
        if (["Won", "Lost"].includes(String(row.Stage || ""))) return;
        subject = String(row["Lead Name"] || "Unnamed lead");
        kind = "lead";
      } else {
        dueDate = String(row["Next Payment Date"] || row["Due Date"] || "").slice(0, 10);
        amount = row["Status"] === "Paid"
          ? 0
          : record.template === "finance"
            ? Math.max(0, (Number(row["Total Amount"]) || 0) - (Number(row["Received Amount"]) || 0))
            : row["Balance Amount"] !== "" && row["Balance Amount"] != null
              ? Number(row["Balance Amount"])
              : (Number(row["Total Amount"]) || 0) - (Number(row["Received Amount"]) || 0);
        if (!(amount > 0)) return;
        subject = String(row["Project Name"] || row.Client || "Unnamed project");
        kind = "payment";
      }

      const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dueDate);
      if (!dateParts) return;
      const parsedDate = new Date(Date.UTC(
        Number(dateParts[1]),
        Number(dateParts[2]) - 1,
        Number(dateParts[3]),
      ));
      if (
        parsedDate.getUTCFullYear() !== Number(dateParts[1]) ||
        parsedDate.getUTCMonth() !== Number(dateParts[2]) - 1 ||
        parsedDate.getUTCDate() !== Number(dateParts[3])
      ) return;
      const daysUntil = Math.floor(
        (new Date(dueDate + "T00:00:00Z").getTime() - new Date(today + "T00:00:00Z").getTime()) /
          86400000,
      );
      if (daysUntil > 7) return;
      reminders.push({
        id: String(row.ID || ""),
        kind: kind,
        subject: subject,
        dueDate: dueDate,
        daysUntil: daysUntil,
        amount: amount,
        domain: record.domain,
        table: record.table,
        sheetName: record.sheetName,
      });
    });
  });
  return reminders.sort((a, b) => a.daysUntil - b.daysUntil || a.subject.localeCompare(b.subject));
}

function installDailyReminderTrigger() {
  if (getReminderRecipients_().length === 0) {
    throw new Error("Set REMINDER_EMAILS in Apps Script project settings before installing the reminder trigger.");
  }
  ScriptApp.getProjectTriggers()
    .filter(trigger => trigger.getHandlerFunction() === "sendDailyReminderEmails")
    .forEach(trigger => ScriptApp.deleteTrigger(trigger));
  ScriptApp.newTrigger("sendDailyReminderEmails")
    .timeBased()
    .everyDays(1)
    .atHour(8)
    .create();
  return "Daily reminder emails are scheduled around 8 AM in the Apps Script project time zone.";
}

function getReminderRecipients_() {
  return String(
    PropertiesService.getScriptProperties().getProperty("REMINDER_EMAILS") || "",
  )
    .split(",")
    .map(email => email.trim())
    .filter(Boolean);
}

function sendDailyReminderEmails() {
  const recipients = getReminderRecipients_();
  if (recipients.length === 0) {
    throw new Error("Set REMINDER_EMAILS in Apps Script project settings before enabling email reminders.");
  }

  const reminders = getReminders_();
  if (reminders.length === 0) return "No reminders to send.";

  const lines = reminders.map(reminder => {
    const dueLabel = reminder.daysUntil < 0
      ? Math.abs(reminder.daysUntil) + " days overdue"
      : reminder.daysUntil === 0
        ? "due today"
        : "due in " + reminder.daysUntil + " days";
    const amount = reminder.kind === "payment"
      ? " | Balance: INR " + Number(reminder.amount).toLocaleString("en-IN")
      : "";
    return "- " + reminder.kind.toUpperCase() + ": " + reminder.subject +
      " (" + reminder.domain + " / " + reminder.table + "), " +
      dueLabel + " on " + reminder.dueDate + amount;
  });

  MailApp.sendEmail({
    to: recipients.join(","),
    subject: "BDM Tracker: " + reminders.length + " upcoming reminder" + (reminders.length === 1 ? "" : "s"),
    body: "Here are the leads and payments due within the next 7 days:\n\n" +
      lines.join("\n") +
      "\n\nOpen BDM Tracker to review each record.",
  });
  return "Reminder email sent.";
}

function createDomain_(domainRaw) {
  const domain = validateName_(domainRaw, "Domain name", 30);
  const ss = getSpreadsheet_();
  const meta = getOrCreateMetaSheet_(ss);
  const records = readMetaRecords_(ss);
  if (records.some(r => r.domain.toLowerCase() === domain.toLowerCase())) {
    throw new Error('Domain "' + domain + '" already exists');
  }
  meta.appendRow([domain, "", "", "", "[]", ""]);
  return { ok: true, domain: domain };
}

function deleteDomain_(domainRaw) {
  const domain = String(domainRaw || "").trim();
  if (!domain) throw new Error("Domain name is required");
  const ss = getSpreadsheet_();
  const meta = getOrCreateMetaSheet_(ss);
  const records = readMetaRecords_(ss);
  const matching = records.filter(r => r.domain === domain);
  if (matching.length === 0) throw new Error("Domain not found");

  // Delete all tabs belonging to this domain
  matching.forEach(r => {
    if (r.sheetName) {
      const tab = ss.getSheetByName(r.sheetName);
      if (tab) {
        // Google Sheets requires at least one visible sheet
        if (ss.getSheets().length <= 1) {
          ss.insertSheet("Sheet1");
        }
        ss.deleteSheet(tab);
      }
    }
  });

  // Delete meta rows bottom-up
  matching
    .map(r => r.rowIndex)
    .sort((a, b) => b - a)
    .forEach(idx => meta.deleteRow(idx));

  return { ok: true };
}

function uniqueSheetName_(ss, domain, table) {
  const base = (domain + " - " + table).replace(INVALID_NAME_REGEX, "-").slice(0, 95);
  let candidate = base;
  let counter = 2;
  while (ss.getSheetByName(candidate) || candidate === META_SHEET_NAME) {
    const suffix = " (" + counter + ")";
    candidate = base.slice(0, 100 - suffix.length) + suffix;
    counter++;
  }
  return candidate;
}

function sanitizeOptionColors_(options, rawColors) {
  const colors = {};
  if (!rawColors || typeof rawColors !== "object" || Array.isArray(rawColors)) return colors;
  (Array.isArray(options) ? options : []).forEach(option => {
    const color = rawColors[option];
    if (typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color)) {
      Object.defineProperty(colors, option, {
        value: color,
        enumerable: true,
        configurable: true,
        writable: true,
      });
    }
  });
  return colors;
}

function sanitizeColumns_(columns) {
  if (!Array.isArray(columns)) return [];
  const seen = {};
  const result = [];
  columns.forEach(col => {
    const name = validateName_(col && col.name, "Column name", 80);
    if (name.toLowerCase() === "id") return;
    if (name.toLowerCase() === CREATED_DATE_COLUMN_NAME.toLowerCase()) {
      throw new Error('"' + CREATED_DATE_COLUMN_NAME + '" is added automatically');
    }
    if (seen[name.toLowerCase()]) {
      throw new Error('Duplicate column name "' + name + '"');
    }
    seen[name.toLowerCase()] = true;
    const type = String((col && col.type) || "text");
    const options = Array.isArray(col && col.options) ? col.options.map(String).filter(Boolean) : [];
    result.push({
      name: name,
      type: type,
      options: options,
      optionColors: type === "dropdown" ? sanitizeOptionColors_(options, col && col.optionColors) : {},
    });
  });
  return result;
}

function createTable_(domainRaw, tableRaw, templateRaw, columnsRaw) {
  const domain = validateName_(domainRaw, "Domain name", 30);
  const table = validateName_(tableRaw, "Table name", 60);
  const template = String(templateRaw || "blank").trim() || "blank";
  const userColumns = sanitizeColumns_(columnsRaw);
  if (userColumns.length === 0) throw new Error("At least one column is required");

  const ss = getSpreadsheet_();
  const createdDate = todayDate_(ss);
  const columns = userColumns
    .map(col => Object.assign({}, col, { createdDate: createdDate }))
    .concat([{
      name: CREATED_DATE_COLUMN_NAME,
      type: "date",
      options: [],
      createdDate: createdDate,
      system: "createdDate",
    }]);
  const meta = getOrCreateMetaSheet_(ss);
  const records = readMetaRecords_(ss);

  const domainRecords = records.filter(r => r.domain === domain);
  if (domainRecords.some(r => r.table && r.table.toLowerCase() === table.toLowerCase())) {
    throw new Error('Table "' + table + '" already exists in "' + domain + '"');
  }

  const sheetName = uniqueSheetName_(ss, domain, table);
  const sheet = ss.insertSheet(sheetName);
  const headers = ["ID"].concat(columns.map(c => c.name));
  sheet.appendRow(headers);

  const placeholder = domainRecords.find(r => !r.table);
  const rowValues = [domain, table, sheetName, template, JSON.stringify(columns), createdDate];
  if (placeholder) {
    meta.getRange(placeholder.rowIndex, 1, 1, 6).setValues([rowValues]);
  } else {
    meta.appendRow(rowValues);
  }

  return {
    ok: true,
    entry: {
      domain: domain,
      table: table,
      sheetName: sheetName,
      template: template,
      columns: columns,
      createdDate: createdDate,
    },
  };
}

function deleteTable_(domainRaw, tableRaw) {
  const domain = String(domainRaw || "").trim();
  const table = String(tableRaw || "").trim();
  const ss = getSpreadsheet_();
  const meta = getOrCreateMetaSheet_(ss);
  const records = readMetaRecords_(ss);
  const domainRecords = records.filter(r => r.domain === domain);
  const target = domainRecords.find(r => r.table === table);
  if (!target) throw new Error("Table not found");

  if (target.sheetName) {
    const tab = ss.getSheetByName(target.sheetName);
    if (tab) {
      if (ss.getSheets().length <= 1) {
        ss.insertSheet("Sheet1");
      }
      ss.deleteSheet(tab);
    }
  }

  const remainingTables = domainRecords.filter(r => r.table && r.table !== table);
  if (remainingTables.length === 0) {
    // Keep domain alive as an empty domain
    meta.getRange(target.rowIndex, 1, 1, 6).setValues([[domain, "", "", "", "[]", ""]]);
  } else {
    meta.deleteRow(target.rowIndex);
  }

  return { ok: true };
}

function addColumn_(domainRaw, tableRaw, columnRaw) {
  const domain = String(domainRaw || "").trim();
  const table = String(tableRaw || "").trim();
  const colName = validateName_(columnRaw && columnRaw.name, "Column name", 80);
  if (colName.toLowerCase() === "id") throw new Error("ID column is reserved");
  if (colName.toLowerCase() === CREATED_DATE_COLUMN_NAME.toLowerCase()) {
    throw new Error('"' + CREATED_DATE_COLUMN_NAME + '" is added automatically');
  }

  const ss = getSpreadsheet_();
  const meta = getOrCreateMetaSheet_(ss);
  const records = readMetaRecords_(ss);
  const target = records.find(r => r.domain === domain && r.table === table);
  if (!target) throw new Error("Table not found");

  if (target.columns.some(c => c.name.toLowerCase() === colName.toLowerCase())) {
    throw new Error('Column "' + colName + '" already exists');
  }

  const newCol = {
    name: colName,
    type: String((columnRaw && columnRaw.type) || "text"),
    options: Array.isArray(columnRaw && columnRaw.options) ? columnRaw.options.map(String).filter(Boolean) : [],
    createdDate: todayDate_(ss),
  };
  newCol.optionColors = newCol.type === "dropdown"
    ? sanitizeOptionColors_(newCol.options, columnRaw && columnRaw.optionColors)
    : {};

  const sheet = ss.getSheetByName(target.sheetName);
  if (!sheet) throw new Error("Sheet tab not found");
  const lastCol = sheet.getLastColumn();
  sheet.getRange(1, lastCol + 1).setValue(colName);

  const updatedCols = target.columns.concat([newCol]);
  meta.getRange(target.rowIndex, 5).setValue(JSON.stringify(updatedCols));

  return { ok: true, columns: updatedCols };
}

function deleteColumn_(domainRaw, tableRaw, columnNameRaw) {
  const domain = String(domainRaw || "").trim();
  const table = String(tableRaw || "").trim();
  const colName = String(columnNameRaw || "").trim();
  if (!colName || colName.toLowerCase() === "id") {
    throw new Error("The ID column cannot be deleted");
  }

  const ss = getSpreadsheet_();
  const meta = getOrCreateMetaSheet_(ss);
  const records = readMetaRecords_(ss);
  const target = records.find(r => r.domain === domain && r.table === table);
  if (!target) throw new Error("Table not found");
  const targetColumn = target.columns.find(column => column.name === colName);
  if (targetColumn && targetColumn.system === "createdDate") {
    throw new Error('"' + CREATED_DATE_COLUMN_NAME + '" is managed automatically');
  }

  const sheet = ss.getSheetByName(target.sheetName);
  if (!sheet) throw new Error("Sheet tab not found");

  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0].map(v => String(v).trim());
  const colIdx = headers.findIndex(h => h === colName);
  if (colIdx > 0) {
    sheet.deleteColumn(colIdx + 1);
  }

  const updatedCols = target.columns.filter(c => c.name !== colName);
  meta.getRange(target.rowIndex, 5).setValue(JSON.stringify(updatedCols));

  return { ok: true, columns: updatedCols };
}

function updateColumn_(domainRaw, tableRaw, columnNameRaw, nameRaw, typeRaw, optionsRaw, optionColorsRaw, renamesRaw) {
  const domain = String(domainRaw || "").trim();
  const table = String(tableRaw || "").trim();
  const columnName = String(columnNameRaw || "").trim();
  const name = validateName_(nameRaw, "Column name", 80);
  if (name.toLowerCase() === "id") throw new Error('"ID" is reserved and added automatically');
  const type = String(typeRaw || "");
  const validTypes = ["text", "number", "currency", "date", "dropdown", "phone"];
  if (validTypes.indexOf(type) < 0) throw new Error("Invalid column type");
  if (name.toLowerCase() === CREATED_DATE_COLUMN_NAME.toLowerCase()) {
    throw new Error('"' + CREATED_DATE_COLUMN_NAME + '" is managed automatically');
  }

  const ss = getSpreadsheet_();
  const meta = getOrCreateMetaSheet_(ss);
  const target = readMetaRecords_(ss).find(r => r.domain === domain && r.table === table);
  if (!target) throw new Error("Table not found");
  const column = target.columns.find(item => item.name === columnName);
  if (!column) throw new Error("Column not found");
  if (column.system === "createdDate") {
    throw new Error('"' + CREATED_DATE_COLUMN_NAME + '" is managed automatically');
  }
  if (target.columns.some(item => item.name !== columnName && item.name.toLowerCase() === name.toLowerCase())) {
    throw new Error('Column "' + name + '" already exists');
  }

  const options = [];
  const seen = {};
  (type === "dropdown" && Array.isArray(optionsRaw) ? optionsRaw : []).forEach(optionRaw => {
    const option = String(optionRaw || "").trim();
    const key = option.toLowerCase();
    if (option && !seen[key]) {
      seen[key] = true;
      options.push(option);
    }
  });
  if (type === "dropdown" && options.length === 0) {
    throw new Error("A dropdown must have at least one option");
  }
  const optionColors = type === "dropdown"
    ? sanitizeOptionColors_(options, optionColorsRaw)
    : {};

  const sheet = ss.getSheetByName(target.sheetName);
  if (!sheet) throw new Error("Sheet tab not found");
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0].map(value => String(value).trim());
  const columnIndex = headers.findIndex(header => header === columnName);
  if (columnIndex < 0) throw new Error("Column not found in sheet");

  if (column.type === "dropdown" && type === "dropdown" && sheet.getLastRow() > 1) {
    const renameMap = (Array.isArray(renamesRaw) ? renamesRaw : [])
      .filter(rename => rename && (column.options || []).indexOf(String(rename.from || "")) >= 0)
      .map(rename => ({ from: String(rename.from), to: String(rename.to || "").trim() }))
      .filter(rename => rename.from && rename.to);
    if (renameMap.length > 0) {
      const range = sheet.getRange(2, columnIndex + 1, sheet.getLastRow() - 1, 1);
      range.setValues(range.getValues().map(row => {
        const rename = renameMap.find(item => item.from === String(row[0]));
        return [rename ? rename.to : row[0]];
      }));
    }
  }

  if (name !== columnName) sheet.getRange(1, columnIndex + 1).setValue(name);
  const updatedColumns = target.columns.map(item => item.name === columnName
    ? Object.assign({}, item, { name: name, type: type, options: options, optionColors: optionColors })
    : item,
  );
  meta.getRange(target.rowIndex, 5).setValue(JSON.stringify(updatedColumns));
  return { ok: true, columns: updatedColumns };
}

function updateDropdownOptions_(domainRaw, tableRaw, columnNameRaw, optionsRaw, renamesRaw) {
  const domain = String(domainRaw || "").trim();
  const table = String(tableRaw || "").trim();
  const columnName = String(columnNameRaw || "").trim();
  const options = [];
  const seen = {};
  (Array.isArray(optionsRaw) ? optionsRaw : []).forEach(optionRaw => {
    const option = String(optionRaw || "").trim();
    const key = option.toLowerCase();
    if (option && !seen[key]) {
      seen[key] = true;
      options.push(option);
    }
  });
  if (options.length === 0) throw new Error("A dropdown must have at least one option");

  const ss = getSpreadsheet_();
  const meta = getOrCreateMetaSheet_(ss);
  const target = readMetaRecords_(ss).find(r => r.domain === domain && r.table === table);
  if (!target) throw new Error("Table not found");
  const column = target.columns.find(c => c.name === columnName && c.type === "dropdown");
  if (!column) throw new Error("Dropdown column not found");

  const sheet = ss.getSheetByName(target.sheetName);
  if (!sheet) throw new Error("Sheet tab not found");
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0].map(value => String(value).trim());
  const columnIndex = headers.findIndex(header => header === columnName);
  if (columnIndex < 0) throw new Error("Dropdown column not found in sheet");

  const validRenames = Array.isArray(renamesRaw) ? renamesRaw : [];
  if (sheet.getLastRow() > 1 && validRenames.length > 0) {
    const range = sheet.getRange(2, columnIndex + 1, sheet.getLastRow() - 1, 1);
    const values = range.getValues();
    const renameMap = [];
    validRenames.forEach(rename => {
      const from = String(rename && rename.from || "");
      const to = String(rename && rename.to || "").trim();
      if (from && to && (column.options || []).indexOf(from) >= 0) {
        renameMap.push({ from: from, to: to });
      }
    });
    const updatedValues = values.map(row => {
      const rename = renameMap.find(item => item.from === String(row[0]));
      return [rename ? rename.to : row[0]];
    });
    range.setValues(updatedValues);
  }

  const updatedColumns = target.columns.map(col =>
    col.name === columnName
      ? Object.assign({}, col, { options: options, optionColors: sanitizeOptionColors_(options, col.optionColors) })
      : col,
  );
  meta.getRange(target.rowIndex, 5).setValue(JSON.stringify(updatedColumns));
  return { ok: true, columns: updatedColumns };
}

function ensureCreationDates_() {
  const ss = getSpreadsheet_();
  const meta = getOrCreateMetaSheet_(ss);
  const today = todayDate_(ss);
  const records = readMetaRecords_(ss);

  records.forEach(record => {
    if (!record.table || !record.sheetName) return;
    const sheet = ss.getSheetByName(record.sheetName);
    if (!sheet) throw new Error('Sheet "' + record.sheetName + '" not found');

    const columns = record.columns.map(column => Object.assign({}, column));
    let createdDateColumn = columns.find(column =>
      String(column.name || "").toLowerCase() === CREATED_DATE_COLUMN_NAME.toLowerCase(),
    );
    if (createdDateColumn && createdDateColumn.type !== "date") {
      throw new Error('"' + CREATED_DATE_COLUMN_NAME + '" must be a date column in "' + record.table + '"');
    }

    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    let createdDateIndex = headers.findIndex(header =>
      header.toLowerCase() === CREATED_DATE_COLUMN_NAME.toLowerCase(),
    );
    if (createdDateIndex < 0) {
      createdDateIndex = headers.length;
      sheet.getRange(1, createdDateIndex + 1).setValue(CREATED_DATE_COLUMN_NAME);
    } else if (headers[createdDateIndex] !== CREATED_DATE_COLUMN_NAME) {
      sheet.getRange(1, createdDateIndex + 1).setValue(CREATED_DATE_COLUMN_NAME);
    }

    if (!createdDateColumn) {
      createdDateColumn = {
        name: CREATED_DATE_COLUMN_NAME,
        type: "date",
        options: [],
        createdDate: today,
        system: "createdDate",
      };
      columns.push(createdDateColumn);
    } else {
      createdDateColumn.name = CREATED_DATE_COLUMN_NAME;
      createdDateColumn.createdDate = createdDateColumn.createdDate || today;
      createdDateColumn.system = "createdDate";
    }

    const lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      const lastColumn = sheet.getLastColumn();
      const dataRange = sheet.getRange(2, 1, lastRow - 1, lastColumn);
      const dataRows = dataRange.getValues();
      let changed = false;
      const updatedValues = dataRows.map(row => {
        const value = row[createdDateIndex];
        const hasOtherData = row.some((cell, index) =>
          index !== createdDateIndex && cell != null && String(cell).trim() !== "",
        );
        if ((value == null || String(value).trim() === "") && hasOtherData) {
          changed = true;
          return [today];
        }
        return [value];
      });
      if (changed) {
        sheet.getRange(2, createdDateIndex + 1, updatedValues.length, 1).setValues(updatedValues);
      }
    }

    meta.getRange(record.rowIndex, 5).setValue(JSON.stringify(columns));
  });
  return { ok: true };
}

function getSheetRows_(sheetName) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) throw new Error('Sheet "' + sheetName + '" not found');
  if (sheet.getLastRow() < 2) return [];

  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(h => String(h).trim());
  const timeZone = ss.getSpreadsheetTimeZone();

  return values
    .slice(1)
    .filter(row => row.some(cell => cell !== ""))
    .map(row => {
      const item = {};
      headers.forEach((header, idx) => {
        if (!header) return;
        const val = row[idx];
        item[header] = val instanceof Date ? Utilities.formatDate(val, timeZone, "yyyy-MM-dd") : val;
      });
      return item;
    });
}

function addRow_(sheetName, data) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(String(sheetName || ""));
  if (!sheet) throw new Error('Sheet "' + sheetName + '" not found');

  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0].map(h => String(h).trim());
  const item = Object.assign({}, data || {});
  item.ID = item.ID || Utilities.getUuid();
  if (headers.indexOf(CREATED_DATE_COLUMN_NAME) >= 0) {
    item[CREATED_DATE_COLUMN_NAME] = todayDate_(ss);
  }

  const rowValues = headers.map(h => (h.toLowerCase() === "id" ? item.ID : (item[h] == null ? "" : item[h])));
  sheet.appendRow(rowValues);
  return {
    ok: true,
    id: item.ID,
    createdDate: headers.indexOf(CREATED_DATE_COLUMN_NAME) >= 0 ? item[CREATED_DATE_COLUMN_NAME] : "",
  };
}

function bulkAddRows_(sheetName, rows) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(String(sheetName || ""));
  if (!sheet) throw new Error('Sheet "' + sheetName + '" not found');
  if (!Array.isArray(rows) || rows.length === 0) {
    return { ok: true, ids: [], createdDate: "" };
  }

  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0].map(h => String(h).trim());
  const hasCreatedDate = headers.indexOf(CREATED_DATE_COLUMN_NAME) >= 0;
  const createdDate = hasCreatedDate ? todayDate_(ss) : "";
  const ids = [];
  const matrix = rows.map((data) => {
    const item = Object.assign({}, data || {});
    item.ID = item.ID || Utilities.getUuid();
    ids.push(item.ID);
    if (hasCreatedDate) {
      item[CREATED_DATE_COLUMN_NAME] = createdDate;
    }
    return headers.map(h => (h.toLowerCase() === "id" ? item.ID : (item[h] == null ? "" : item[h])));
  });

  const startRow = sheet.getLastRow() + 1;
  sheet.getRange(startRow, 1, matrix.length, headers.length).setValues(matrix);
  return {
    ok: true,
    ids: ids,
    createdDate: createdDate,
  };
}

function updateRow_(sheetName, id, data) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(String(sheetName || ""));
  if (!sheet) throw new Error('Sheet "' + sheetName + '" not found');

  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(h => String(h).trim());
  const idCol = headers.findIndex(h => h.toLowerCase() === "id");
  if (idCol < 0) throw new Error("ID column not found");

  const rowIndex = values.findIndex((row, idx) => idx > 0 && String(row[idCol]) === String(id));
  if (rowIndex < 1) throw new Error("Row not found");

  const timeZone = ss.getSpreadsheetTimeZone();
  const existing = {};
  headers.forEach((h, idx) => {
    const val = values[rowIndex][idx];
    existing[h] = val instanceof Date ? Utilities.formatDate(val, timeZone, "yyyy-MM-dd") : val;
  });

  const merged = Object.assign(existing, data || {});
  merged.ID = id;
  if (headers.indexOf(CREATED_DATE_COLUMN_NAME) >= 0) {
    merged[CREATED_DATE_COLUMN_NAME] = existing[CREATED_DATE_COLUMN_NAME];
  }
  const rowValues = headers.map((h, idx) => (merged[h] == null ? values[rowIndex][idx] : merged[h]));
  sheet.getRange(rowIndex + 1, 1, 1, headers.length).setValues([rowValues]);
  return { ok: true };
}

function deleteRow_(sheetName, id) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(String(sheetName || ""));
  if (!sheet) throw new Error('Sheet "' + sheetName + '" not found');

  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(h => String(h).trim());
  const idCol = headers.findIndex(h => h.toLowerCase() === "id");
  if (idCol < 0) throw new Error("ID column not found");

  const rowIndex = values.findIndex((row, idx) => idx > 0 && String(row[idCol]) === String(id));
  if (rowIndex < 1) throw new Error("Row not found");

  sheet.deleteRow(rowIndex + 1);
  return { ok: true };
}

function json(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
