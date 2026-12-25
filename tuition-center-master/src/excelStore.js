// excelStore.js
// Handles the 4 fixed Excel workbooks (one per Group) that hold student admission
// records. Each workbook has one sheet with a fixed set of columns, ending in a
// blank "Fee Payment" column that the teacher fills in later.

const path = require("path");
const fs = require("fs");
const ExcelJS = require("exceljs");

const GROUPS = ["A", "B", "C", "D"];
const EXCEL_DIR = path.join(__dirname, "..", "data", "excel");

const COLUMNS = [
  { header: "Sr No.", key: "srNo", width: 8 },
  { header: "Name", key: "name", width: 24 },
  { header: "Class", key: "className", width: 12 },
  { header: "Subject", key: "subject", width: 18 },
  { header: "Group No.", key: "groupNo", width: 10 },
  { header: "Address", key: "address", width: 32 },
  { header: "WhatsApp Number", key: "whatsapp", width: 18 },
  { header: "Father's Number", key: "fatherNumber", width: 18 },
  { header: "Phone (Login)", key: "phone", width: 16 },
  { header: "Admission Date", key: "admissionDate", width: 16 },
  { header: "Fee Payment", key: "feePayment", width: 20 },
];

function filePathForGroup(group) {
  return path.join(EXCEL_DIR, `Group-${group}.xlsx`);
}

function isValidGroup(group) {
  return GROUPS.includes(String(group).toUpperCase());
}

async function ensureWorkbook(group) {
  const filePath = filePathForGroup(group);
  if (fs.existsSync(filePath)) return filePath;

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(`Group ${group}`);
  sheet.columns = COLUMNS;
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).alignment = { vertical: "middle", horizontal: "center" };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  await workbook.xlsx.writeFile(filePath);
  return filePath;
}

async function ensureAllWorkbooks() {
  if (!fs.existsSync(EXCEL_DIR)) fs.mkdirSync(EXCEL_DIR, { recursive: true });
  for (const g of GROUPS) {
    await ensureWorkbook(g);
  }
}

async function addStudentRow(group, record) {
  const g = String(group).toUpperCase();
  if (!isValidGroup(g)) throw new Error(`Invalid group: ${group}`);
  const filePath = await ensureWorkbook(g);

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  const sheet = workbook.getWorksheet(`Group ${g}`);

  const srNo = sheet.rowCount; // header is row 1, so this is the next data row number

  // NOTE: ExcelJS does not persist column `key` metadata once a workbook is
  // reloaded from an existing file, so object-keyed addRow() silently drops
  // values on every row after the first. Adding by explicit array (matching
  // the fixed COLUMNS order) avoids relying on that metadata entirely.
  sheet.addRow([
    srNo,
    record.name,
    record.className,
    record.subject,
    g,
    record.address,
    record.whatsapp,
    record.fatherNumber,
    record.phone,
    new Date().toLocaleDateString("en-IN"),
    "", // Fee Payment — left blank for the teacher to fill in later
  ]);

  await workbook.xlsx.writeFile(filePath);
  return srNo;
}

async function getSheetData(group) {
  const g = String(group).toUpperCase();
  if (!isValidGroup(g)) throw new Error(`Invalid group: ${group}`);
  const filePath = await ensureWorkbook(g);

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  const sheet = workbook.getWorksheet(`Group ${g}`);

  const rows = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return; // skip header
    const values = row.values; // 1-indexed array
    rows.push({
      rowNumber,
      srNo: values[1],
      name: values[2],
      className: values[3],
      subject: values[4],
      groupNo: values[5],
      address: values[6],
      whatsapp: values[7],
      fatherNumber: values[8],
      phone: values[9],
      admissionDate: values[10],
      feePayment: values[11] || "",
    });
  });

  return { columns: COLUMNS, rows };
}

async function updateRow(group, rowNumber, updates) {
  const g = String(group).toUpperCase();
  if (!isValidGroup(g)) throw new Error(`Invalid group: ${group}`);
  const filePath = await ensureWorkbook(g);

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  const sheet = workbook.getWorksheet(`Group ${g}`);

  const row = sheet.getRow(Number(rowNumber));
  if (!row || row.number === 1) throw new Error("Invalid row");

  const fieldToColumn = {
    name: 2,
    className: 3,
    subject: 4,
    groupNo: 5,
    address: 6,
    whatsapp: 7,
    fatherNumber: 8,
    phone: 9,
    admissionDate: 10,
    feePayment: 11,
  };

  for (const [field, value] of Object.entries(updates)) {
    const col = fieldToColumn[field];
    if (col) row.getCell(col).value = value;
  }
  row.commit();

  await workbook.xlsx.writeFile(filePath);
  return true;
}

async function deleteRow(group, rowNumber) {
  const g = String(group).toUpperCase();
  if (!isValidGroup(g)) throw new Error(`Invalid group: ${group}`);
  const filePath = await ensureWorkbook(g);

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  const sheet = workbook.getWorksheet(`Group ${g}`);
  sheet.spliceRows(Number(rowNumber), 1);

  await workbook.xlsx.writeFile(filePath);
  return true;
}

module.exports = {
  GROUPS,
  EXCEL_DIR,
  isValidGroup,
  ensureAllWorkbooks,
  filePathForGroup,
  addStudentRow,
  getSheetData,
  updateRow,
  deleteRow,
};
