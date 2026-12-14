import { useEffect, useState } from "react";
import "./index.css";

const API_URL = "http://localhost:5000/api";

function LockIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function formatSize(bytes) {
  const kb = bytes / 1024;
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(kb))} KB`;
}

function fileExt(name) {
  const m = /\.([a-z0-9]+)$/i.exec(name || "");
  return m ? m[1].slice(0, 4).toUpperCase() : "FILE";
}

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem("token") || "");
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("user");
    return saved ? JSON.parse(saved) : null;
  });

  const [authMode, setAuthMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("user");

  const [files, setFiles] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // Share panel state
  const [sharingFileId, setSharingFileId] = useState(null);
  const [shareEmail, setShareEmail] = useState("");
  const [canView, setCanView] = useState(true);
  const [canDownload, setCanDownload] = useState(false);
  const [expiresInMinutes, setExpiresInMinutes] = useState("");
  const [revoked, setRevoked] = useState(false);

  // Viewer modal state
  const [viewerData, setViewerData] = useState(null);

  function saveSession(nextToken, nextUser) {
    setToken(nextToken);
    setUser(nextUser);
    localStorage.setItem("token", nextToken);
    localStorage.setItem("user", JSON.stringify(nextUser));
  }

  function logout() {
    setToken("");
    setUser(null);
    setFiles([]);
    setSharingFileId(null);
    closeViewer();
    localStorage.removeItem("token");
    localStorage.removeItem("user");
  }

  function closeViewer() {
    if (viewerData?.url) {
      URL.revokeObjectURL(viewerData.url);
    }
    setViewerData(null);
  }

  async function fetchFiles(activeToken = token) {
    if (!activeToken) return;
    setErrorMsg("");
    try {
      const res = await fetch(`${API_URL}/files`, {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) logout();
        throw new Error(data.error || "Failed to load files");
      }
      setFiles(data.files || []);
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  useEffect(() => {
    if (token) {
      fetchFiles(token);
    }
  }, [token]);

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");

    const endpoint = authMode === "login" ? "/auth/login" : "/auth/register";
    const payload =
      authMode === "login" ? { email, password } : { email, password, role };

    try {
      const res = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Authentication failed");

      saveSession(data.token, data.user);
      setEmail("");
      setPassword("");
      setStatusMsg(`Signed in as ${data.user.email} (${data.user.role})`);
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  async function handleUpload(e) {
    e.preventDefault();
    if (!selectedFile) return;
    setErrorMsg("");
    setStatusMsg("");

    const formData = new FormData();
    formData.append("file", selectedFile);

    try {
      const res = await fetch(`${API_URL}/files`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");

      setSelectedFile(null);
      e.target.reset();
      setStatusMsg(`Uploaded "${data.file.name}"`);
      fetchFiles();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  async function handleViewFile(file) {
    setErrorMsg("");
    closeViewer();
    try {
      const res = await fetch(`${API_URL}/files/${file.id}/view`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Cannot view file");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      setViewerData({ file, url, mimeType: file.mime_type });
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  async function handleDownloadFile(file) {
    setErrorMsg("");
    try {
      const res = await fetch(`${API_URL}/files/${file.id}/download`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Cannot download file");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  async function handleShareSubmit(e) {
    e.preventDefault();
    if (!sharingFileId) return;
    setErrorMsg("");
    setStatusMsg("");

    try {
      const res = await fetch(`${API_URL}/files/${sharingFileId}/share`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          email: shareEmail,
          canView,
          canDownload,
          expiresInMinutes: expiresInMinutes ? Number(expiresInMinutes) : null,
          revoked,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update permissions");

      setStatusMsg(data.message);
      setSharingFileId(null);
      setShareEmail("");
      setExpiresInMinutes("");
      setRevoked(false);
      fetchFiles();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  /* ---------------- Sign in ---------------- */
  if (!token || !user) {
    return (
      <div className="auth">
        <div className="auth-inner">
          <div className="wordmark">
            <LockIcon /> FileVault
          </div>

          <div>
            <h1>{authMode === "login" ? "Welcome back" : "Create your account"}</h1>
            <p className="sub">
              {authMode === "login"
                ? "Sign in to see your files."
                : "It only takes a minute."}
            </p>
          </div>

          <div className="tabs">
            <button type="button" className={`tab ${authMode === "login" ? "active" : ""}`} onClick={() => setAuthMode("login")}>
              Log in
            </button>
            <button type="button" className={`tab ${authMode === "register" ? "active" : ""}`} onClick={() => setAuthMode("register")}>
              Register
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="auth-form">
            <label className="field">
              <span>Email</span>
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </label>
            <label className="field">
              <span>Password</span>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </label>
            {authMode === "register" && (
              <label className="field">
                <span>Account type</span>
                <select className="input" value={role} onChange={(e) => setRole(e.target.value)}>
                  <option value="user">user</option>
                  <option value="admin">admin</option>
                </select>
              </label>
            )}
            <button type="submit" className="btn btn-primary btn-block">
              {authMode === "login" ? "Log in" : "Create account"}
            </button>
          </form>

          {errorMsg && <div className="alert alert-error">{errorMsg}</div>}
          {statusMsg && <div className="alert alert-success">{statusMsg}</div>}
        </div>
      </div>
    );
  }

  /* ---------------- Files ---------------- */
  return (
    <>
      <header className="topbar">
        <div className="wrap">
          <div className="wordmark">
            <LockIcon /> FileVault
          </div>
          <div className="user">
            <span className="user-email">{user.email}</span>
            <button className="btn" onClick={logout}>Log out</button>
          </div>
        </div>
      </header>

      <main className="wrap main">
        <div className="page-head">
          <h1>Your files</h1>
          <p>Files you own, and files other people have shared with you.</p>
        </div>

        {errorMsg && <div className="alert alert-error">{errorMsg}</div>}
        {statusMsg && <div className="alert alert-success">{statusMsg}</div>}

        <form onSubmit={handleUpload} className="upload">
          <div>
            <div className="upload-title">Add a file</div>
            <div className="upload-hint">{selectedFile ? selectedFile.name : "Choose a file from your device."}</div>
          </div>
          <div className="upload-actions">
            <label className="btn">
              Choose file
              <input className="file-input" type="file" onChange={(e) => setSelectedFile(e.target.files?.[0] || null)} />
            </label>
            <button type="submit" className="btn btn-primary" disabled={!selectedFile}>
              Upload
            </button>
          </div>
        </form>

        <section>
          <div className="list-head">
            <h2>All files</h2>
            <span>{files.length} {files.length === 1 ? "file" : "files"}</span>
          </div>

          {files.length === 0 ? (
            <div className="empty">
              <strong>Nothing here yet</strong>
              Upload a file above and it will show up here.
            </div>
          ) : (
            <div className="file-grid">
              {files.map((file) => {
                const isOwner = file.owner_id === user.id;
                const isOwnerOrAdmin = isOwner || user.role === "admin";
                const allowView = isOwnerOrAdmin || file.can_view === 1;
                const allowDownload = isOwnerOrAdmin || file.can_download === 1;
                const access = isOwner
                  ? "You own this file"
                  : user.role === "admin"
                  ? "You have admin access"
                  : allowView && allowDownload
                  ? "You can view and download"
                  : allowView
                  ? "You can view only"
                  : allowDownload
                  ? "You can download only"
                  : "No access right now";

                return (
                  <article key={file.id} className="file-card">
                    <div className="file-top">
                      <div className="ext" aria-hidden="true">{fileExt(file.name)}</div>
                      <div className="file-text">
                        <div className="file-name">{file.name}</div>
                        <div className="file-meta">
                          {formatSize(file.size_bytes)} · {isOwner ? "uploaded by you" : `from ${file.owner_email}`}
                        </div>
                      </div>
                    </div>
                    <div className="file-access">{access}</div>
                    <div className="file-actions">
                      <button className="btn btn-primary" onClick={() => handleViewFile(file)} disabled={!allowView}>View</button>
                      <button className="btn" onClick={() => handleDownloadFile(file)} disabled={!allowDownload}>Download</button>
                      <span className="spacer" />
                      {isOwnerOrAdmin && (
                        <button
                          className="btn btn-quiet"
                          onClick={() => {
                            setSharingFileId(file.id);
                            setShareEmail("");
                            setCanView(true);
                            setCanDownload(false);
                            setExpiresInMinutes("");
                            setRevoked(false);
                          }}
                        >
                          Share
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {sharingFileId && (
          <section className="share">
            <h3>Share this file</h3>
            <form onSubmit={handleShareSubmit} className="share-form">
              <label className="field">
                <span>Who do you want to share with?</span>
                <input className="input" type="email" placeholder="their email address" value={shareEmail} onChange={(e) => setShareEmail(e.target.value)} required />
              </label>
              <label className="check">
                <input type="checkbox" checked={canView} onChange={(e) => setCanView(e.target.checked)} />
                They can view it
              </label>
              <label className="check">
                <input type="checkbox" checked={canDownload} onChange={(e) => setCanDownload(e.target.checked)} />
                They can download it
              </label>
              <label className="field">
                <span>Access ends after (minutes, optional)</span>
                <input className="input" type="number" min="1" value={expiresInMinutes} onChange={(e) => setExpiresInMinutes(e.target.value)} />
              </label>
              <label className="check">
                <input type="checkbox" checked={revoked} onChange={(e) => setRevoked(e.target.checked)} />
                Remove their access
              </label>
              <div className="row">
                <button type="submit" className="btn btn-primary">Save</button>
                <button type="button" className="btn" onClick={() => setSharingFileId(null)}>Cancel</button>
              </div>
            </form>
          </section>
        )}
      </main>

      {viewerData && (
        <div className="backdrop">
          <div className="modal">
            <div className="modal-head">
              <div className="modal-title">{viewerData.file.name}</div>
              <button className="btn" onClick={closeViewer}>Close</button>
            </div>
            <div className="viewer">
              {(viewerData.mimeType || "").startsWith("image/") ? (
                <img src={viewerData.url} alt={viewerData.file.name} />
              ) : (
                <iframe src={viewerData.url} title={viewerData.file.name} />
              )}
              <div className="watermark">{user.email} • DRM VIEW</div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}