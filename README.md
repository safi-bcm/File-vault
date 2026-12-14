# FileVault

A full-stack secure file vault and Digital Rights Management (DRM) web application built with React, Vite, Node.js, Express, and SQLite.

## Features

- **Authentication & Role-Based Access Control (RBAC):** Secure user registration and login using JWT and `bcryptjs`, supporting standard `user` and `admin` roles.
- **Private File Storage:** Upload, list, download, and delete files stored in a protected `private_files/` directory (not publicly served).
- **DRM Sharing & Access Controls:** Share files with specific recipients using granular permissions (`view` or `download`), optional expiration timestamps, and instant access revocation.
- **Watermarked Preview:** Built-in preview modal that overlays dynamic user/timestamp watermarks on protected documents and images.
- **Responsive Card-Based UI:** Clean full-screen interface with file cards, permission badges, and upload/sharing panels.

## Tech Stack

- **Frontend:** React, Vite, Vanilla CSS
- **Backend:** Node.js, Express, Multer, JSON Web Tokens (`jsonwebtoken`), `bcryptjs`, `cors`, `dotenv`
- **Database:** SQLite (`better-sqlite3`)
- **Deployment:** Vercel (Frontend) & Render (Backend)

## Project Structure

```text
File-vault/
├── backend/
│   ├── src/
│   │   └── server.js        # Express API, auth, RBAC, DRM & file endpoints
│   ├── private_files/       # Protected uploaded files (gitignored)
│   ├── vault.db             # SQLite database (gitignored)
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── App.jsx          # Main React application & modals
│   │   ├── index.css        # Full-screen card-based UI styling
│   │   └── main.jsx
│   └── package.json
└── README.md
