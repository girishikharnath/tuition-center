require("dotenv").config();

const path = require("path");
const express = require("express");
const cookieSession = require("cookie-session");

const userStore = require("./userStore");
const telegramBot = require("./telegramBot");
const excelStore = require("./excelStore");

const app = express();
const PORT = process.env.PORT || 3000;

const TEACHER_USERNAME = process.env.TEACHER_USERNAME || "teacher";
const TEACHER_PASSWORD = process.env.TEACHER_PASSWORD || "changeme123";
const SESSION_SECRET = process.env.SESSION_SECRET || "dev-secret-change-me";

app.use(express.json());
app.use(
  cookieSession({
    name: "tuition-session",
    secret: SESSION_SECRET,
    maxAge: 12 * 60 * 60 * 1000, // 12 hours
  })
);

// ---------- Auth guards ----------

function requireStudent(req, res, next) {
  if (!req.session.studentPhone) {
    return res.status(401).json({ error: "Not logged in" });
  }
  next();
}

function requireTeacher(req, res, next) {
  if (!req.session.teacher) {
    return res.status(401).json({ error: "Not logged in" });
  }
  next();
}

// ---------- Student auth API ----------

// Check whether a phone number already has an account (decides signup vs login on the frontend)
app.post("/api/auth/check", (req, res) => {
  const { phone } = req.body;
  if (!phone) return res.status(400).json({ error: "Phone number required" });
  res.json({ exists: userStore.userExists(phone) });
});

// Send an OTP to the student's linked Telegram chat (used during first-time signup)
app.post("/api/auth/send-otp", async (req, res) => {
  const { phone } = req.body;
  if (!phone || String(phone).replace(/\D/g, "").length < 10) {
    return res.status(400).json({ error: "Enter a valid 10-digit phone number" });
  }

  if (!telegramBot.isPhoneLinked(phone)) {
    return res.status(409).json({
      error: "not_linked",
      message:
        "This phone number hasn't been linked to Telegram yet. Message our bot and share your contact first.",
      botUsername: telegramBot.getBotUsername(),
    });
  }

  const result = await telegramBot.sendOtp(phone);
  if (result.delivered === false) {
    return res.status(409).json({ error: result.reason });
  }

  const response = { sent: true };
  if (result.delivered === "demo") {
    // Demo mode only: hand the code back so you can test without a real bot.
    response.demoCode = result.demoCode;
  }
  res.json(response);
});

// Verify the OTP, then create the account with the chosen password
app.post("/api/auth/signup", async (req, res) => {
  const { phone, otp, password } = req.body;
  if (!phone || !otp || !password) {
    return res.status(400).json({ error: "Phone, OTP and password are all required" });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: "Password must be at least 6 characters" });
  }
  if (userStore.userExists(phone)) {
    return res.status(409).json({ error: "An account already exists for this number. Please log in instead." });
  }

  const check = telegramBot.verifyOtp(phone, otp);
  if (!check.valid) {
    return res.status(400).json({ error: `Invalid OTP (${check.reason})` });
  }

  await userStore.createUser(phone, password);
  req.session.studentPhone = userStore.normalizePhone(phone);
  res.json({ success: true });
});

// Returning students: phone + password
app.post("/api/auth/login", async (req, res) => {
  const { phone, password } = req.body;
  if (!phone || !password) {
    return res.status(400).json({ error: "Phone and password required" });
  }
  const ok = await userStore.verifyPassword(phone, password);
  if (!ok) return res.status(401).json({ error: "Incorrect phone number or password" });

  req.session.studentPhone = userStore.normalizePhone(phone);
  res.json({ success: true });
});

app.post("/api/auth/logout", (req, res) => {
  req.session = null;
  res.json({ success: true });
});

app.get("/api/auth/session", (req, res) => {
  res.json({ loggedIn: !!req.session.studentPhone, phone: req.session.studentPhone || null });
});

// ---------- Admission form API ----------

app.post("/api/admission", requireStudent, async (req, res) => {
  const { name, className, subject, groupNo, address, whatsapp, fatherNumber } = req.body;

  if (!name || !className || !subject || !groupNo || !address || !whatsapp || !fatherNumber) {
    return res.status(400).json({ error: "All fields are required" });
  }
  if (!excelStore.isValidGroup(groupNo)) {
    return res.status(400).json({ error: "Group must be A, B, C or D" });
  }

  try {
    const srNo = await excelStore.addStudentRow(groupNo, {
      name,
      className,
      subject,
      address,
      whatsapp,
      fatherNumber,
      phone: req.session.studentPhone,
    });
    res.json({ success: true, srNo, group: String(groupNo).toUpperCase() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not save admission record" });
  }
});

// ---------- Teacher auth API ----------

app.post("/api/teacher/login", (req, res) => {
  const { username, password } = req.body;
  if (username === TEACHER_USERNAME && password === TEACHER_PASSWORD) {
    req.session.teacher = true;
    return res.json({ success: true });
  }
  res.status(401).json({ error: "Incorrect username or password" });
});

app.post("/api/teacher/logout", (req, res) => {
  req.session = null;
  res.json({ success: true });
});

app.get("/api/teacher/session", (req, res) => {
  res.json({ loggedIn: !!req.session.teacher });
});

// ---------- Teacher sheet management API ----------

app.get("/api/teacher/sheets/:group", requireTeacher, async (req, res) => {
  try {
    const data = await excelStore.getSheetData(req.params.group);
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put("/api/teacher/sheets/:group/rows/:rowNumber", requireTeacher, async (req, res) => {
  try {
    await excelStore.updateRow(req.params.group, req.params.rowNumber, req.body);
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete("/api/teacher/sheets/:group/rows/:rowNumber", requireTeacher, async (req, res) => {
  try {
    await excelStore.deleteRow(req.params.group, req.params.rowNumber);
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get("/api/teacher/sheets/:group/download", requireTeacher, (req, res) => {
  if (!excelStore.isValidGroup(req.params.group)) {
    return res.status(400).send("Invalid group");
  }
  const filePath = excelStore.filePathForGroup(req.params.group);
  res.download(filePath, `Group-${req.params.group.toUpperCase()}.xlsx`);
});

// ---------- Page routes (gated) ----------

const PUBLIC_DIR = path.join(__dirname, "..", "public");

app.get("/", (req, res) => {
  if (req.session.studentPhone) return res.redirect("/admission.html");
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

app.get("/admission.html", (req, res) => {
  if (!req.session.studentPhone) return res.redirect("/");
  res.sendFile(path.join(PUBLIC_DIR, "admission.html"));
});

app.get("/teacher-dashboard.html", (req, res) => {
  if (!req.session.teacher) return res.redirect("/teacher-login.html");
  res.sendFile(path.join(PUBLIC_DIR, "teacher-dashboard.html"));
});

app.use(express.static(PUBLIC_DIR));

// ---------- Startup ----------

async function start() {
  await excelStore.ensureAllWorkbooks();
  telegramBot.initBot();
  app.listen(PORT, () => {
    console.log(`\nTuition centre portal running at http://localhost:${PORT}`);
    console.log(`Teacher dashboard login: ${TEACHER_USERNAME} / ${TEACHER_PASSWORD}`);
    if (telegramBot.isDemoMode()) {
      console.log("Running with DEMO OTP mode (see console for codes when a student requests one).\n");
    }
  });
}

start();
