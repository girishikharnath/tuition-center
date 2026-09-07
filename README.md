# Sunrise Tuition Centre — Admission Portal

A small full-stack web app for a tuition centre:

- **Students** log in with phone number + OTP (sent via Telegram) + password, then
  fill an admission form (name, class, subject, group, address, WhatsApp number,
  father's number).
- Each submission is saved as a row in one of **4 fixed Excel workbooks** —
  `Group-A.xlsx`, `Group-B.xlsx`, `Group-C.xlsx`, `Group-D.xlsx` — chosen by the
  "Group no." the student selects. Every row ends with a blank **Fee Payment**
  column.
- **Teachers** log in separately and can view each group's sheet in a table,
  edit any field (including Fee Payment) inline, delete a record, or download
  the raw `.xlsx` file.

## 1. Install

```bash
npm install
cp .env.example .env
```

## 2. Configure `.env`

Open `.env` and set:

- `TEACHER_USERNAME` / `TEACHER_PASSWORD` — the teacher login. **Change these
  before using this for real.**
- `SESSION_SECRET` — any long random string.
- `TELEGRAM_BOT_TOKEN` — see below. Leave it as `DEMO` to test everything
  locally without Telegram.

### Demo mode (no Telegram setup needed)

With `TELEGRAM_BOT_TOKEN=DEMO`, OTPs aren't sent anywhere — they're printed in
the server's terminal and also returned in the signup API response, so the
website will show you the code directly. This is the fastest way to try the
whole flow.

### Going live with real Telegram OTPs

1. Open Telegram, message **@BotFather**, and send `/newbot`. Follow the
   prompts to name your bot; BotFather gives you a token like
   `123456:ABC-DEF...`.
2. Put that token in `.env` as `TELEGRAM_BOT_TOKEN`.
3. Restart the server. It will log `Connected as @yourbotname`.
4. **Important limitation:** Telegram bots can only message a user who has
   messaged the bot first. So before a student can receive an OTP, they must
   open your bot (`t.me/yourbotname`), tap **Start**, and share their phone
   number when the bot asks. The website walks new students through this
   automatically — if their number isn't linked yet, it shows them the bot
   link and waits for them to come back and try again.

## 3. Run it

```bash
npm start
```

Visit `http://localhost:3000`.

- Student portal: `http://localhost:3000/`
- Teacher login: `http://localhost:3000/teacher-login.html`

## How data is stored

This demo uses simple files instead of a database, which is fine for a small
tuition centre but worth knowing about:

- `data/users.json` — student accounts (phone number + hashed password). Never
  commit this file; it's already in `.gitignore`.
- `data/telegram_links.json` — maps phone numbers to Telegram chat IDs.
- `data/excel/Group-A.xlsx` (and B/C/D) — the actual student records, created
  automatically on first run.

Because everything is file-based, only run one instance of the server at a
time, and make regular backups of the `data/` folder.

## Notes on the "OTP + password" login

- **First-time students** (signup): phone number → verify via Telegram OTP →
  set a password → account created and admission form appears.
- **Returning students** (login): phone number → password. OTP isn't asked
  again on every login, since it was already used to verify the phone number.
  If you'd rather require OTP on every login too, that's a small change to
  `src/server.js`'s `/api/auth/login` route — just ask.

## Extending this later

- Swap the JSON files for a real database (Postgres/MongoDB/SQLite) once you
  have more than a handful of students — the `userStore.js` and
  `excelStore.js` modules are the only places that would need to change.
- Deploy anywhere that runs Node.js (a VPS, Railway, Render, etc.). Keep the
  `data/` folder on persistent storage, not an ephemeral filesystem.
- Add HTTPS in front of it (e.g. via a reverse proxy like Caddy or Nginx)
  before using this outside your local network, since phone numbers and
  passwords are sent in plain requests otherwise.
