const steps = {
  phone: document.getElementById("step-phone"),
  login: document.getElementById("step-login"),
  linktelegram: document.getElementById("step-linktelegram"),
  otp: document.getElementById("step-otp"),
};
const notice = document.getElementById("notice");

let currentPhone = "";

function showStep(name) {
  Object.values(steps).forEach((el) => el.classList.remove("active"));
  steps[name].classList.add("active");
}

function showNotice(message, type = "error") {
  notice.textContent = message;
  notice.className = `notice show ${type}`;
}

function clearNotice() {
  notice.className = "notice";
}

async function api(url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body || {}),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

document.getElementById("btn-continue").addEventListener("click", async () => {
  clearNotice();
  const phone = document.getElementById("phone").value.trim();
  if (phone.replace(/\D/g, "").length < 10) {
    return showNotice("Enter a valid 10-digit phone number.");
  }
  currentPhone = phone;

  const { data } = await api("/api/auth/check", { phone });
  if (data.exists) {
    showStep("login");
  } else {
    await requestOtp();
  }
});

document.getElementById("back-from-login").addEventListener("click", () => {
  clearNotice();
  showStep("phone");
});
document.getElementById("back-from-link").addEventListener("click", () => {
  clearNotice();
  showStep("phone");
});

document.getElementById("btn-login").addEventListener("click", async () => {
  clearNotice();
  const password = document.getElementById("login-password").value;
  if (!password) return showNotice("Enter your password.");

  const { ok, data } = await api("/api/auth/login", { phone: currentPhone, password });
  if (!ok) return showNotice(data.error || "Login failed.");
  window.location.href = "/admission.html";
});

async function requestOtp() {
  clearNotice();
  const { ok, status, data } = await api("/api/auth/send-otp", { phone: currentPhone });

  if (!ok && data.error === "not_linked") {
    const botUsername = data.botUsername;
    const linkText = document.getElementById("bot-link-text");
    if (botUsername) {
      linkText.innerHTML = `<a href="https://t.me/${botUsername}" target="_blank" rel="noopener">@${botUsername}</a>`;
    }
    showStep("linktelegram");
    return;
  }

  if (!ok) {
    showNotice(data.error || "Could not send OTP.");
    return;
  }

  if (data.demoCode) {
    showNotice(`Demo mode: your OTP is ${data.demoCode} (also printed in the server console).`, "success");
  } else {
    showNotice("OTP sent to your Telegram.", "success");
  }
  showStep("otp");
}

document.getElementById("btn-recheck").addEventListener("click", requestOtp);
document.getElementById("resend-otp").addEventListener("click", requestOtp);

document.getElementById("btn-signup").addEventListener("click", async () => {
  clearNotice();
  const otp = document.getElementById("otp").value.trim();
  const password = document.getElementById("new-password").value;

  if (otp.length !== 6) return showNotice("Enter the 6-digit OTP.");
  if (password.length < 6) return showNotice("Password must be at least 6 characters.");

  const { ok, data } = await api("/api/auth/signup", { phone: currentPhone, otp, password });
  if (!ok) return showNotice(data.error || "Could not verify OTP.");
  window.location.href = "/admission.html";
});
