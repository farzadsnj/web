const KEY = "jwt";

// localStorage throws in private-browsing modes and when storage is full;
// log the reason instead of taking down the whole app.
export function readToken() {
  try {
    return localStorage.getItem(KEY) || "";
  } catch (e) {
    console.error("Could not read the stored token:", e);
    return "";
  }
}

export function writeToken(token) {
  try {
    localStorage.setItem(KEY, token);
  } catch (e) {
    console.error("Could not persist the token; the session ends with this tab:", e);
  }
}

export function clearToken() {
  try {
    localStorage.removeItem(KEY);
  } catch (e) {
    console.error("Could not clear the stored token:", e);
  }
}
