const notice = document.getElementById("notice");

function showNotice(message, type = "error") {
  notice.textContent = message;
  notice.className = `notice show ${type}`;
}

document.getElementById("btn-logout").addEventListener("click", async () => {
  await fetch("/api/auth/logout", { method: "POST" });
  window.location.href = "/";
});

document.getElementById("btn-submit").addEventListener("click", async () => {
  notice.className = "notice";

  const payload = {
    name: document.getElementById("name").value.trim(),
    className: document.getElementById("className").value.trim(),
    subject: document.getElementById("subject").value.trim(),
    groupNo: document.getElementById("groupNo").value,
    address: document.getElementById("address").value.trim(),
    whatsapp: document.getElementById("whatsapp").value.trim(),
    fatherNumber: document.getElementById("fatherNumber").value.trim(),
  };

  for (const [key, value] of Object.entries(payload)) {
    if (!value) {
      return showNotice("Please fill in every field before submitting.");
    }
  }

  const res = await fetch("/api/admission", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    return showNotice(data.error || "Could not submit the form.");
  }

  document.getElementById("form-wrap").style.display = "none";
  document.getElementById("success-group").textContent = `Group ${data.group}`;
  document.getElementById("success-wrap").style.display = "block";
});
