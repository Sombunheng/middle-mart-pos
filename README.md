# Middle Mart POS

Point of sale for Middle Mart: selling with USD and riel, products and stock,
purchases, customers and debt, online orders, staff attendance and payroll,
reports, backups. The staff app works in Khmer and English.

- `backend/` – FastAPI + PostgreSQL (Python)
- `frontend/` – React + Vite (the app staff use in the browser)
- `deploy/mac/` – scripts that install the POS on a Mac and start it automatically
- `deploy/windows/` – the same for a Windows PC

---

## Install on a new Mac

### 1. Install the tools (once)

Open **Terminal** and run:

```bash
# Homebrew (skip if you already have it)
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

brew install postgresql@17 node python git
brew services start postgresql@17
```

### 2. Get the code

```bash
git clone https://github.com/Sombunheng/middle-mart-pos.git
cd middle-mart-pos
```

### 3. Create the database

```bash
createuser -P middlemart          # asks you to choose a password
createdb -O middlemart middlemart_pos
```

### 4. Create `backend/.env`

```bash
cp backend/.env.example backend/.env
open -e backend/.env
```

Fill in at least:

```
DATABASE_URL=postgresql://middlemart:YOUR_DB_PASSWORD@localhost:5432/middlemart_pos
SECRET_KEY=a-long-random-string            # make one with: openssl rand -hex 32
ADMIN_PASSWORD=password-for-the-first-admin
```

Optional, for Telegram alerts (see [Telegram alerts](#telegram-alerts)):

```
TELEGRAM_BOT_TOKEN=123456:ABC-your-bot-token
TELEGRAM_CHAT_ID=-1001234567890
```

`backend/.env` holds passwords and tokens. It is **not** saved in git, so set
it up by hand on every computer and never share it.

### 5. Run the installer

Double-click **`deploy/mac/install.command`** in Finder (or run it in Terminal).

It installs the Python packages, creates the database tables, builds the app,
makes the POS start by itself when the Mac starts, and puts these on the Desktop:

- **Middle Mart POS** – opens the POS in the browser
- **Restart POS** – restarts it if something looks stuck

At the end it prints the address phones on the shop Wi-Fi can use
(e.g. `http://192.168.1.20:8000`, needed for attendance check-in).

### 6. Create the first admin user

```bash
cd backend
venv/bin/python create_admin.py
```

Log in as **admin** with the `ADMIN_PASSWORD` from step 4.
Skip this if you restore a backup (next step): the backup has your users.

### 7. Your data

- **Moving the shop to this Mac:** on the old Mac open **Settings → Backups →
  Back up now → Download**. On the new Mac, **Settings → Backups → Upload
  backup → Restore**. Products, sales, customers, debts, staff and photos all
  come across.
- **Starting fresh:** in **Settings**, fill in the shop details and the
  **exchange rate** (the POS can't sell without one), then add categories,
  units and products.

---

## Install on a Windows PC

### 1. Install the tools (once)

- **PostgreSQL 17** – installer from <https://www.postgresql.org/download/windows/>.
  Keep port **5432** and write down the password you choose for the `postgres` user.
- **Python** – <https://www.python.org/downloads/>. On the first screen tick
  **"Add python.exe to PATH"**.
- **Node.js** (LTS) – <https://nodejs.org/>
- **Git** – <https://git-scm.com/download/win>

### 2. Get the code

Open **Command Prompt**:

```bat
git clone https://github.com/Sombunheng/middle-mart-pos.git
cd middle-mart-pos
```

### 3. Create the database

```bat
"C:\Program Files\PostgreSQL\17\bin\createuser.exe" -U postgres -P middlemart
"C:\Program Files\PostgreSQL\17\bin\createdb.exe" -U postgres -O middlemart middlemart_pos
```

The first asks for the new `middlemart` password (twice), then the `postgres`
password from step 1.

### 4. Create `backend\.env`

```bat
copy backend\.env.example backend\.env
notepad backend\.env
```

Fill it in as in [step 4 for Mac](#4-create-backendenv), and add the folder
with the PostgreSQL tools (used for backups):

```
PG_BIN_DIR="C:\Program Files\PostgreSQL\17\bin"
```

### 5. Run the installer

Double-click **`deploy\windows\install.bat`**.

It installs the Python packages, creates the database tables, builds the app,
makes the POS start by itself when you log in to Windows, and puts **Middle
Mart POS** and **Restart POS** on the Desktop. Windows asks once for permission
to open port 8000 in the firewall, so phones on the shop Wi-Fi can reach the
POS (needed for attendance check-in). At the end it prints that address.

The log is in `%LOCALAPPDATA%\MiddleMartPOS\pos.log`.

### 6. Create the first admin user, and your data

```bat
cd backend
venv\Scripts\python create_admin.py
```

Then continue with [step 7 for Mac](#7-your-data) (restore a backup, or start fresh).

---

## Update to a new version

```bash
cd middle-mart-pos
git pull
```

Then run the installer again: **`deploy/mac/install.command`** on a Mac,
**`deploy\windows\install.bat`** on Windows. It updates packages and database
tables and rebuilds the app. Your data stays.

To stop the POS starting automatically, run `uninstall.command` (Mac) or
`uninstall.bat` (Windows). Data and backups are kept.

---

## Telegram alerts

The server can post alerts to a Telegram group: staff requests (day off,
borrow money, problems), staff check-in / check-out, and new or cancelled
online orders.

1. In Telegram, open **@BotFather**, send `/newbot`, and copy the token.
2. Add the bot to your admin group and send any message in the group.
3. Open `https://api.telegram.org/bot<TOKEN>/getUpdates` in a browser and copy
   the group's `"chat":{"id": ...}` number (a group id starts with `-`).
   Don't use the bot's own id (the number before `:` in the token).
4. Put both in `backend/.env` (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`).
5. Test it, then restart the POS:

   ```bash
   cd backend && venv/bin/python -m app.services.telegram_service
   ```

---

## Development

Run the backend and frontend separately while working on the code:

```bash
# backend (http://localhost:8000, API docs at /docs)
cd backend
python3 -m venv venv && venv/bin/pip install -r requirements.txt
venv/bin/alembic upgrade head
venv/bin/uvicorn app.main:app --reload

# frontend (http://localhost:5173)
cd frontend
npm install
npm run dev
```

Useful commands in `frontend/`:

- `npm run build` – type-check and build the app
- `npm run lint` – lint
- `npm run i18n:check` – list text that has no Khmer translation yet

### Khmer / English

Screen text is written in English inside `t('...')`, and the Khmer for it lives
in `frontend/src/i18n/km/` (one file per area). Text without Khmer shows in
English. After adding text, run `npm run i18n:check` and add the missing Khmer.

### Database changes

Change the models in `backend/app/models/`, then add a migration in
`backend/alembic/versions/` and run `venv/bin/alembic upgrade head`.
