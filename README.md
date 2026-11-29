# Yamini Sahu — Front-End Developer & Designer Portfolio & CMS

A production-ready, high-performance portfolio website for Yamini Sahu featuring a pure HTML/CSS/JavaScript frontend served alongside a robust Node.js/Express backend with persistent JSON storage and an invisible, keyboard-triggered CMS Studio.

---

## Architecture & Stack

- **Runtime & Server**: Node.js + Express 4
- **Content Storage**: Persistent JSON file (`data/content.json`), with atomic writes to prevent data corruption during restarts or simultaneous edits.
- **Asset Storage**: Static uploads directory (`/uploads`) for profile images, project media, and resume PDFs.
- **Authentication**: Single admin account with password stored strictly as a bcrypt hash in `.env`. Sessions are managed using HTTP-only, SameSite=Strict JWT cookies with a 2-hour lifespan.
- **Protection**:
  - `helmet` Content Security Policy headers
  - Same-origin CORS enforcement
  - `express-rate-limit` on `/api/login` (brute-force defense) and `/api/contact` (anti-spam defense)
  - Recursive input sanitization stripping HTML/script tags to prevent stored XSS
  - `multer` file whitelist (JPEG, PNG, WEBP, SVG, GIF, PDF) with a 5MB size limit and safe filename generation
  - Directory traversal prevention on `/api/upload/:filename`

---

## Directory Structure

```
Portfolio/
├── .env.example              # Environment variables template
├── .env                      # Local environment configuration (git-ignored)
├── package.json              # Project dependencies and lifecycle scripts
├── README.md                 # Setup, API documentation, and deployment guides
├── scripts/
│   ├── hash-password.js      # CLI utility to generate bcrypt password hashes
│   └── test-server.js        # Automated backend API and routing test suite
├── server/
│   ├── server.js             # Express application entrypoint and clean routing
│   ├── config.js             # Environment variables, path definitions, atomic storage
│   ├── middleware/
│   │   ├── auth.js           # requireAuth middleware & express-rate-limit instances
│   │   └── upload.js         # Multer diskStorage config with whitelist and 5MB limit
│   └── routes/
│       ├── auth.js           # /api/login, /api/logout, /api/auth/check
│       ├── content.js        # /api/content (GET, PUT) and /api/reset (POST)
│       ├── upload.js         # /api/upload (POST) and /api/upload/:filename (DELETE)
│       └── contact.js        # /api/contact (POST) and /api/messages (GET, PATCH, DELETE)
├── data/
│   ├── default-content.json  # Seed template with factory defaults
│   └── content.json          # Primary editable content file (persists across restarts)
├── uploads/                  # Uploaded images and CV PDFs served at /uploads
└── public/                   # Frontend client (HTML, CSS, JS, Assets)
    ├── index.html            # Home page
    ├── services.html         # Services page
    ├── about.html            # About page
    ├── skills.html           # Skills page
    ├── projects.html         # Projects showcase page
    ├── project.html          # Individual project detail case study
    ├── contact.html          # Contact page
    ├── 404.html              # Custom 404 error page
    ├── css/
    ├── js/
    └── assets/
```

---

## Quick Start (Local Development)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

The default `.env` provides:
- `PORT=3000`
- `NODE_ENV=development`
- `JWT_SECRET=super_secret_jwt_key_yamini_sahu_portfolio_change_me_in_prod`
- `ADMIN_PASSWORD_HASH`: Pre-configured hash for password `admin123`.

To generate a custom password hash:
```bash
npm run hash "YourSecurePasswordHere"
```
Paste the printed `ADMIN_PASSWORD_HASH=...` line into your `.env` file.

### 3. Run the Development Server
```bash
npm run dev
```

Visit the website in your browser at:
```
http://localhost:3000
```

---

## Hidden CMS Access

The portfolio includes an integrated CMS Studio for Yamini Sahu:
1. Navigate to any page on `http://localhost:3000`.
2. Press <kbd>Alt</kbd> + <kbd>Y</kbd>.
3. Enter your admin password (default: `admin123`) in the authentication modal.
4. The centered **CMS Studio** will open, allowing you to edit all content, manage projects, upload photos/CV, update branding, and read contact messages.
5. Click **Save & Publish** to atomically update `data/content.json`.

---

## API Endpoints

### Public Endpoints
| Endpoint | Method | Description |
|---|---|---|
| `GET /api/content` | `GET` | Returns full portfolio content JSON (**excluding** private messages). |
| `POST /api/contact` | `POST` | Validates & stores contact message in `data/content.json`. Optionally sends SMTP email notification. (Rate-limited). |
| `GET /api/auth/check` | `GET` | Returns `{ authenticated: boolean }` based on valid JWT cookie or Bearer token. |
| `GET /health` | `GET` | Liveness probe returning server uptime and status. |

### Admin Endpoints (`requireAuth`)
| Endpoint | Method | Description |
|---|---|---|
| `POST /api/login` | `POST` | Authenticates password, sets HTTP-only `SameSite=Strict` JWT cookie (2h). (Rate-limited). |
| `POST /api/logout` | `POST` | Clears administrative JWT session cookie. |
| `PUT /api/content` | `PUT` | Deeply sanitizes and updates `data/content.json` while preserving contact inquiries. |
| `POST /api/upload` | `POST` | Multipart upload (JPEG, PNG, WEBP, SVG, GIF, PDF up to 5MB). Returns `{ fileUrl }`. |
| `DELETE /api/upload/:filename` | `DELETE` | Removes an unused uploaded asset, with path traversal prevention. |
| `GET /api/messages` | `GET` | Returns all visitor contact messages. |
| `PATCH /api/messages/:id` | `PATCH` | Marks a contact message as read (`read: true`). |
| `DELETE /api/messages/:id` | `DELETE` | Deletes a contact message by ID. |
| `POST /api/reset` | `POST` | Restores `data/content.json` from `data/default-content.json`. |

---

## Production Deployment

### Persistent Storage Requirement
> [!IMPORTANT]
> Both the `/data` folder (`data/content.json`) and `/uploads` folder (`/uploads`) must be attached to a **Persistent Volume / Disk** on cloud platforms like Render or Railway. Because container filesystems are ephemeral, any container restart or redeploy will wipe local files unless they reside on an attached persistent volume.

### Deploying to Render
1. Push your repository to GitHub / GitLab.
2. In the Render Dashboard, select **New** &rarr; **Web Service**.
3. Settings:
   - **Environment**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
4. Set Environment Variables:
   - `NODE_ENV`: `production`
   - `PORT`: `10000` (or leave default for Render)
   - `JWT_SECRET`: A strong 64-character random string
   - `ADMIN_PASSWORD_HASH`: Your custom bcrypt hash
5. **Attach Persistent Disks**:
   - Go to the **Disks** section in Render.
   - Add a persistent disk mounted to `/opt/render/project/src/data` (size: 1 GB is plenty).
   - Add a persistent disk mounted to `/opt/render/project/src/uploads` (size: 5–10 GB).
   - (Or mount a single disk at `/opt/render/project/src/storage` and set `DATA_DIR=/opt/render/project/src/storage/data` and `UPLOADS_DIR=/opt/render/project/src/storage/uploads` in your environment variables).

### Deploying to Railway
1. Click **New Project** &rarr; **Deploy from GitHub repo**.
2. Set Environment Variables in Railway:
   - `NODE_ENV`: `production`
   - `PORT`: `3000`
   - `JWT_SECRET`: Your secure secret key
   - `ADMIN_PASSWORD_HASH`: Your bcrypt hash
3. Add a **Railway Volume**:
   - Under your service settings, navigate to **Volumes** &rarr; **Add Volume**.
   - Set the mount path to `/app/data`.
   - Add a second volume for `/app/uploads` (or set `DATA_DIR` and `UPLOADS_DIR` accordingly).
