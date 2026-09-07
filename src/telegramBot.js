// telegramBot.js
// Handles two things:
//   1. The Telegram bot itself — students message it once to link their phone
//      number to their Telegram chat, so we can DM them OTPs later.
//   2. OTP generation / verification (in-memory, 5 minute expiry).
//
// DEMO MODE: if no TELEGRAM_BOT_TOKEN is set (or it's "DEMO"), OTPs are not
// sent anywhere — they're just logged to the server console and also handed
// back in the API response so you can build/test the flow without setting up
// a real bot yet. Set a real token in .env to switch to live Telegram delivery.

const userStore = require("./userStore");

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const DEMO_MODE = !TOKEN || TOKEN === "DEMO";

const otpStore = new Map(); // phone -> { code, expiresAt }
const OTP_TTL_MS = 5 * 60 * 1000;

let bot = null;
let botUsername = null;

function initBot() {
  if (DEMO_MODE) {
    console.log(
      "[telegramBot] No TELEGRAM_BOT_TOKEN set — running in DEMO MODE. " +
        "OTPs will be printed to this console instead of sent via Telegram."
    );
    return;
  }

  const TelegramBot = require("node-telegram-bot-api");
  bot = new TelegramBot(TOKEN, { polling: true });

  bot.getMe().then((me) => {
    botUsername = me.username;
    console.log(`[telegramBot] Connected as @${botUsername}`);
  });

  // Greet the student and ask them to share their phone number so we can
  // link it to this Telegram chat.
  bot.onText(/\/start/, (msg) => {
    bot.sendMessage(
      msg.chat.id,
      "Welcome! Tap the button below to share your phone number so we can send " +
        "your login OTP here.",
      {
        reply_markup: {
          keyboard: [
            [{ text: "Share my phone number", request_contact: true }],
          ],
          resize_keyboard: true,
          one_time_keyboard: true,
        },
      }
    );
  });

  bot.on("contact", (msg) => {
    const phone = msg.contact.phone_number;
    userStore.linkTelegramChat(phone, msg.chat.id);
    bot.sendMessage(
      msg.chat.id,
      "Thanks! Your Telegram is now linked. Go back to the website and tap " +
        "'Send OTP' to continue."
    );
  });
}

function getBotUsername() {
  return botUsername;
}

function isDemoMode() {
  return DEMO_MODE;
}

function generateOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

async function sendOtp(phone) {
  const code = generateOtp();
  otpStore.set(userStore.normalizePhone(phone), {
    code,
    expiresAt: Date.now() + OTP_TTL_MS,
  });

  if (DEMO_MODE) {
    console.log(`[telegramBot][DEMO] OTP for ${phone}: ${code}`);
    return { delivered: "demo", demoCode: code };
  }

  const chatId = userStore.getChatIdForPhone(phone);
  if (!chatId) {
    return { delivered: false, reason: "not_linked" };
  }

  await bot.sendMessage(chatId, `Your tuition centre login OTP is: ${code}\nIt expires in 5 minutes.`);
  return { delivered: true };
}

function verifyOtp(phone, code) {
  const key = userStore.normalizePhone(phone);
  const entry = otpStore.get(key);
  if (!entry) return { valid: false, reason: "no_otp_requested" };
  if (Date.now() > entry.expiresAt) {
    otpStore.delete(key);
    return { valid: false, reason: "expired" };
  }
  if (entry.code !== String(code).trim()) {
    return { valid: false, reason: "incorrect" };
  }
  otpStore.delete(key);
  return { valid: true };
}

function isPhoneLinked(phone) {
  if (DEMO_MODE) return true; // no linking needed in demo mode
  return !!userStore.getChatIdForPhone(phone);
}

module.exports = {
  initBot,
  getBotUsername,
  isDemoMode,
  sendOtp,
  verifyOtp,
  isPhoneLinked,
};
