const jwt = require("jsonwebtoken");
const db = require("../db");

const JWT_SECRET = process.env.JWT_SECRET || "dev-secret";

// 1. Authentication: verify JWT
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing or invalid token" });
  }

  const token = authHeader.split(" ")[1];
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = {
      id: payload.userId,
      email: payload.email,
      role: payload.role,
    };
    next();
  } catch (err) {
    return res.status(401).json({ error: "Token expired or invalid" });
  }
}

// 2. Role authorization: admin-only
function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== "admin") {
    return res.status(403).json({ error: "Admin access required" });
  }
  next();
}

// 3. DRM / Entitlement check: 'view' or 'download'
function checkFileAccess(action) {
  return (req, res, next) => {
    const fileId = Number(req.params.id);
    const userId = req.user.id;

    const file = db.prepare("SELECT * FROM files WHERE id = ?").get(fileId);
    if (!file) {
      return res.status(404).json({ error: "File not found" });
    }

    req.fileRecord = file;

    // Owner or admin always has full access
    if (file.owner_id === userId || req.user.role === "admin") {
      return next();
    }

    // Otherwise check explicit DRM rule in file_access
    const grant = db
      .prepare("SELECT * FROM file_access WHERE file_id = ? AND user_id = ?")
      .get(fileId, userId);

    if (!grant || grant.revoked === 1) {
      return res.status(403).json({ error: "Access denied or revoked" });
    }

    if (grant.expires_at && new Date(grant.expires_at) < new Date()) {
      return res.status(403).json({ error: "Access has expired" });
    }

    if (action === "view" && grant.can_view !== 1) {
      return res.status(403).json({ error: "View permission not granted" });
    }

    if (action === "download" && grant.can_download !== 1) {
      return res.status(403).json({ error: "Download permission not granted" });
    }

    req.accessGrant = grant;
    next();
  };
}

module.exports = { requireAuth, requireAdmin, checkFileAccess };