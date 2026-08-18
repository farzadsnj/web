import ky from "ky";

export const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

export const api = (token) =>
  ky.create({
    prefixUrl: API_BASE,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

// Absolute URL for a server-relative asset path (e.g. an image_url)
export const assetUrl = (path) => `${API_BASE}${path}`;

// Auth is unversioned in backend design
export const login = (username, password) =>
  ky.post(`${API_BASE}/login`, { json: { username, password } }).json();

// Versioned API prefix
export const v1 = (token) => api(token).extend({ prefixUrl: `${API_BASE}/api/v1` });
