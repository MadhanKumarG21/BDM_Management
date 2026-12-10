// BDM Tracker — Google Apps Script Web App (Dynamic Domains & Tables)
// Set Script Property SPREADSHEET_ID to the target spreadsheet ID before deploying.
// Optional: Set Script Property API_KEY to require ?key=... / { key } authentication.

const META_SHEET_NAME = "_BDM_META";
const INVALID_NAME_REGEX = /[:\\/?*\[\]]/;

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    checkApiKey_(params.key);
    const action = String(params.action || "meta");

    if (action === "meta") {
      return json(getMeta_());
    }

    if (action === "rows") {
      const sheetName = String(params.sheet || "");
      if (!sheetName || sheetName === META_SHEET_NAME) {
        return json({ error: "Invalid sheet parameter" });
      }
      return json({ rows: getSheetRows_(sheetName) });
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

    switch (action) {
      case "createDomain":
        return json(createDomain_(body.domain));
      case "deleteDomain":
        return json(deleteDomain_(body.domain));
      case "createTable":
        return json(createTable_(body.domain, body.table, body.template, body.columns));
      case "deleteTable":
        return json(deleteTable_(body.domain, body.table));
      case "addColumn":
        return json(addColumn_(body.domain, body.table, body.column));
      case "deleteColumn":
        return json(deleteColumn_(body.domain, body.table, body.columnName));
      case "add":
        return json(addRow_(body.sheet, body.data));
      case "update":
        return json(updateRow_(body.sheet, body.id, body.data));
      case "delete":
        return json(deleteRow_(body.sheet, body.id));
      default:
        throw new Error("Invalid action: " + action);
    }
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
    meta.appendRow(["domain", "table", "sheetName", "template", "columns"]);
    try {
      meta.hideSheet();
    } catch (_) {}
  }
  return meta;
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
  }));
}

function createDomain_(domainRaw) {
  const domain = validateName_(domainRaw, "Domain name", 30);
  const ss = getSpreadsheet_();
  const meta = getOrCreateMetaSheet_(ss);
  const records = readMetaRecords_(ss);
  if (records.some(r => r.domain.toLowerCase() === domain.toLowerCase())) {
    throw new Error('Domain "' + domain + '" already exists');
  }
  meta.appendRow([domain, "", "", "", "[]"]);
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

function sanitizeColumns_(columns) {
  if (!Array.isArray(columns)) return [];
  const seen = {};
  const result = [];
  columns.forEach(col => {
    const name = validateName_(col && col.name, "Column name", 80);
    if (name.toLowerCase() === "id") return;
    if (seen[name.toLowerCase()]) {
      throw new Error('Duplicate column name "' + name + '"');
    }
    seen[name.toLowerCase()] = true;
    result.push({
      name: name,
      type: String((col && col.type) || "text"),
      options: Array.isArray(col && col.options) ? col.options.map(String).filter(Boolean) : [],
    });
  });
  return result;
}

function createTable_(domainRaw, tableRaw, templateRaw, columnsRaw) {
  const domain = validateName_(domainRaw, "Domain name", 30);
  const table = validateName_(tableRaw, "Table name", 60);
  const template = String(templateRaw || "blank").trim() || "blank";
  const columns = sanitizeColumns_(columnsRaw);
  if (columns.length === 0) throw new Error("At least one column is required");

  const ss = getSpreadsheet_();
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
  const rowValues = [domain, table, sheetName, template, JSON.stringify(columns)];
  if (placeholder) {
    meta.getRange(placeholder.rowIndex, 1, 1, 5).setValues([rowValues]);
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
    meta.getRange(target.rowIndex, 1, 1, 5).setValues([[domain, "", "", "", "[]"]]);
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
  };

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

  const rowValues = headers.map(h => (item[h] == null ? "" : item[h]));
  sheet.appendRow(rowValues);
  return { ok: true, id: item.ID };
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
