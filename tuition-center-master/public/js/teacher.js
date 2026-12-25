const tableWrap = document.getElementById("table-wrap");
const panelTitle = document.getElementById("panel-title");
const downloadBtn = document.getElementById("btn-download");
const notice = document.getElementById("notice");

let currentGroup = "A";

const EDITABLE_FIELDS = [
  { key: "name", label: "Name" },
  { key: "className", label: "Class" },
  { key: "subject", label: "Subject" },
  { key: "address", label: "Address" },
  { key: "whatsapp", label: "WhatsApp Number" },
  { key: "fatherNumber", label: "Father's Number" },
  { key: "feePayment", label: "Fee Payment" },
];
const READONLY_FIELDS = [
  { key: "srNo", label: "Sr No." },
  { key: "phone", label: "Phone (Login)" },
  { key: "admissionDate", label: "Admission Date" },
];

function showNotice(message, type = "error") {
  notice.textContent = message;
  notice.className = `notice show ${type}`;
  setTimeout(() => (notice.className = "notice"), 3000);
}

async function loadGroup(group) {
  currentGroup = group;
  panelTitle.textContent = `Group ${group} records`;
  downloadBtn.href = `/api/teacher/sheets/${group}/download`;
  tableWrap.innerHTML = `<p class="empty-state">Loading records…</p>`;

  const res = await fetch(`/api/teacher/sheets/${group}`);
  if (res.status === 401) {
    window.location.href = "/teacher-login.html";
    return;
  }
  const data = await res.json();
  renderTable(data.rows);
}

function renderTable(rows) {
  if (!rows.length) {
    tableWrap.innerHTML = `<p class="empty-state">No students admitted to this group yet.</p>`;
    return;
  }

  const headers = [...READONLY_FIELDS, ...EDITABLE_FIELDS].map((f) => `<th>${f.label}</th>`).join("");

  const bodyRows = rows
    .map((row) => {
      const readonlyCells = READONLY_FIELDS.map((f) => `<td>${row[f.key] ?? ""}</td>`).join("");
      const editableCells = EDITABLE_FIELDS.map(
        (f) =>
          `<td><input type="text" value="${escapeHtml(row[f.key] ?? "")}" data-row="${row.rowNumber}" data-field="${f.key}" /></td>`
      ).join("");
      return `<tr>${readonlyCells}${editableCells}<td class="row-actions"><button class="icon-btn danger" data-delete="${row.rowNumber}">Delete</button></td></tr>`;
    })
    .join("");

  tableWrap.innerHTML = `
    <table class="records">
      <thead><tr>${headers}<th></th></tr></thead>
      <tbody>${bodyRows}</tbody>
    </table>
  `;

  tableWrap.querySelectorAll("input[data-field]").forEach((input) => {
    input.addEventListener("change", onFieldChange);
  });
  tableWrap.querySelectorAll("button[data-delete]").forEach((btn) => {
    btn.addEventListener("click", onDeleteRow);
  });
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function onFieldChange(e) {
  const rowNumber = e.target.dataset.row;
  const field = e.target.dataset.field;
  const value = e.target.value;

  const res = await fetch(`/api/teacher/sheets/${currentGroup}/rows/${rowNumber}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ [field]: value }),
  });

  if (!res.ok) {
    showNotice("Could not save that change.");
  } else {
    showNotice("Saved.", "success");
  }
}

async function onDeleteRow(e) {
  const rowNumber = e.target.dataset.delete;
  if (!confirm("Remove this student's record from the sheet? This can't be undone.")) return;

  const res = await fetch(`/api/teacher/sheets/${currentGroup}/rows/${rowNumber}`, {
    method: "DELETE",
  });

  if (!res.ok) {
    showNotice("Could not delete that record.");
  } else {
    loadGroup(currentGroup);
  }
}

document.querySelectorAll(".group-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".group-tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    loadGroup(tab.dataset.group);
  });
});

document.getElementById("btn-logout").addEventListener("click", async () => {
  await fetch("/api/teacher/logout", { method: "POST" });
  window.location.href = "/teacher-login.html";
});

loadGroup(currentGroup);
