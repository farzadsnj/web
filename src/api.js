import ky, { HTTPError, TimeoutError } from "ky";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

export const api = (token) =>
  ky.create({
    prefixUrl: API_BASE,
    timeout: 120000, // fractal generation is CPU-bound and can take a while
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

// Auth is unversioned in backend design
export const login = (username, password) =>
  ky.post(`${API_BASE}/login`, { json: { username, password } }).json();

// Versioned API prefix
export const v1 = (token) => api(token).extend({ prefixUrl: `${API_BASE}/api/v1` });

/**
 * Turns any failure from the calls above into a message worth showing.
 * The API reports failures as `{ error: "..." }`, so surface that instead of
 * replacing every problem with the same generic sentence.
 */
export async function apiErrorMessage(error, fallback = "Request failed.") {
  if (error instanceof HTTPError) {
    const body = await error.response.clone().json().catch(() => null);
    const detail = body?.error || error.response.statusText;
    return detail ? `${fallback} ${detail}` : `${fallback} (HTTP ${error.response.status})`;
  }
  if (error instanceof TimeoutError) return `${fallback} The server took too long to respond.`;
  if (error instanceof TypeError) return `${fallback} Could not reach the server.`;
  return error instanceof Error ? `${fallback} ${error.message}` : fallback;
}
