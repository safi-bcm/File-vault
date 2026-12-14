const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const db = require("../db");
const { requireAuth, checkFileAccess } = require("../middleware/auth");

const router = express.Router();

// Ensure private_files folder exists
const privateDir = path.join(__dirname, "..", "..", "private_files");
if (!fs.existsSync(privateDir)) {
  fs.mkdirSync(privateDir, { recursive: true });
}

// Configure Multer to save files with unique names in private_files/
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, privateDir),
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  },
});
const upload = multer({ storage });

// POST /api/files - Upload a file
router.post("/", requireAuth, upload.single("file"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded" });
  }

  const result = db
    .prepare(
      `INSERT INTO files (owner_id, name, mime_type, storage_key, size_bytes)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(
      req.user.id,
      req.file.originalname,
      req.file.mimetype,
      req.file.filename,
      req.file.size
    );

  const created = db
    .prepare("SELECT * FROM files WHERE id = ?")
    .get(result.lastInsertRowid);

  res.status(201).json({ file: created });
});

// GET /api/files - List files user owns or has access to (admin sees all)
router.get("/", requireAuth, (req, res) => {
  if (req.user.role === "admin") {
    const allFiles = db
      .prepare(
        `SELECT files.*, users.email AS owner_email
         FROM files
         JOIN users ON files.owner_id = users.id
         ORDER BY files.created_at DESC`
      )
      .all();
    return res.json({ files: allFiles });
  }

  const files = db
    .prepare(
      `SELECT DISTINCT
         files.*,
         users.email AS owner_email,
         CASE WHEN files.owner_id = ? THEN 1 ELSE COALESCE(fa.can_view, 0) END AS can_view,
         CASE WHEN files.owner_id = ? THEN 1 ELSE COALESCE(fa.can_download, 0) END AS can_download,
         fa.expires_at,
         COALESCE(fa.revoked, 0) AS revoked
       FROM files
       JOIN users ON files.owner_id = users.id
       LEFT JOIN file_access fa
         ON fa.file_id = files.id AND fa.user_id = ?
       WHERE files.owner_id = ?
          OR (fa.user_id = ? AND fa.revoked = 0 AND (fa.expires_at IS NULL OR datetime(fa.expires_at) > datetime('now')))
       ORDER BY files.created_at DESC`
    )
    .all(req.user.id, req.user.id, req.user.id, req.user.id, req.user.id);

  res.json({ files });
});

// POST /api/files/:id/share - Owner or Admin grants/updates/revokes DRM access
router.post("/:id/share", requireAuth, (req, res) => {
  const fileId = Number(req.params.id);
  const { email, canView = true, canDownload = false, expiresInMinutes = null, revoked = false } = req.body;

  const file = db.prepare("SELECT * FROM files WHERE id = ?").get(fileId);
  if (!file) {
    return res.status(404).json({ error: "File not found" });
  }

  if (file.owner_id !== req.user.id && req.user.role !== "admin") {
    return res.status(403).json({ error: "Only the file owner or an admin can manage access" });
  }

  const targetUser = db.prepare("SELECT id, email FROM users WHERE email = ?").get(email);
  if (!targetUser) {
    return res.status(404).json({ error: "Target user email not found" });
  }

  const expiresAt = expiresInMinutes
    ? new Date(Date.now() + Number(expiresInMinutes) * 60 * 1000).toISOString()
    : null;

  db.prepare(
    `INSERT INTO file_access (file_id, user_id, can_view, can_download, expires_at, revoked)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(file_id, user_id) DO UPDATE SET
       can_view = excluded.can_view,
       can_download = excluded.can_download,
       expires_at = excluded.expires_at,
       revoked = excluded.revoked`
  ).run(
    fileId,
    targetUser.id,
    canView ? 1 : 0,
    canDownload ? 1 : 0,
    expiresAt,
    revoked ? 1 : 0
  );

  res.json({ message: `Access updated for ${targetUser.email}` });
});

// GET /api/files/:id/view - Stream file inline for in-app viewing (DRM protected)
router.get("/:id/view", requireAuth, checkFileAccess("view"), (req, res) => {
  const file = req.fileRecord;
  const fullPath = path.join(privateDir, file.storage_key);

  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ error: "Stored file missing on disk" });
  }

  res.setHeader("Content-Type", file.mime_type);
  res.setHeader("Content-Disposition", `inline; filename="${file.name}"`);
  fs.createReadStream(fullPath).pipe(res);
});

// GET /api/files/:id/download - Download file as attachment (DRM protected)
router.get("/:id/download", requireAuth, checkFileAccess("download"), (req, res) => {
  const file = req.fileRecord;
  const fullPath = path.join(privateDir, file.storage_key);

  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ error: "Stored file missing on disk" });
  }

  res.download(fullPath, file.name);
});

module.exports = router;