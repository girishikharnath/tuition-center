// userStore.js
// Very small JSON-file-backed "database" for student accounts. Good enough for
// a local demo; swap for a real database before going to production.

const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");

const DATA_DIR = path.join(__dirname, "..", "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const LINKS_FILE = path.join(DATA_DIR, "telegram_links.json");

function ensureFile(filePath, defaultValue) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, JSON.stringify(defaultValue, null, 2));
  }
}

function readJSON(filePath, defaultValue) {
  ensureFile(filePath, defaultValue);
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch (e) {
    return defaultValue;
  }
}

function writeJSON(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

function normalizePhone(phone) {
  return String(phone).replace(/\D/g, "").slice(-10); // last 10 digits
}

// ---- Users ----

function getUsers() {
  return readJSON(USERS_FILE, {});
}

function saveUsers(users) {
  writeJSON(USERS_FILE, users);
}

function findUser(phone) {
  const users = getUsers();
  return users[normalizePhone(phone)] || null;
}

function userExists(phone) {
  return !!findUser(phone);
}

async function createUser(phone, password) {
  const users = getUsers();
  const key = normalizePhone(phone);
  const passwordHash = await bcrypt.hash(password, 10);
  users[key] = {
    phone: key,
    passwordHash,
    verified: true,
    createdAt: new Date().toISOString(),
  };
  saveUsers(users);
  return users[key];
}

async function verifyPassword(phone, password) {
  const user = findUser(phone);
  if (!user) return false;
  return bcrypt.compare(password, user.passwordHash);
}

// ---- Telegram phone -> chat id links ----
// Populated when a student messages the bot and shares their contact.

function getTelegramLinks() {
  return readJSON(LINKS_FILE, {});
}

function saveTelegramLinks(links) {
  writeJSON(LINKS_FILE, links);
}

function linkTelegramChat(phone, chatId) {
  const links = getTelegramLinks();
  links[normalizePhone(phone)] = chatId;
  saveTelegramLinks(links);
}

function getChatIdForPhone(phone) {
  const links = getTelegramLinks();
  return links[normalizePhone(phone)] || null;
}

module.exports = {
  normalizePhone,
  userExists,
  findUser,
  createUser,
  verifyPassword,
  linkTelegramChat,
  getChatIdForPhone,
};
