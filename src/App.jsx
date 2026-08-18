import React, { useEffect, useMemo, useState } from "react";
import { login, v1 } from "./api";
import { clearToken, readToken, writeToken } from "./storage";
import Login from "./components/Login";
import GenerateForm from "./components/GenerateForm";
import TaskList from "./components/TaskList";

export default function App() {
  const [token, setToken] = useState(readToken);
  const [me, setMe] = useState(null); // { username, role } decoded from JWT payload (optional)
  const authed = !!token;

  useEffect(() => {
    if (!token) return setMe(null);
    try {
      const payload = JSON.parse(atob(token.split(".")[1]));
      setMe({ username: payload.sub, role: payload.role });
    } catch (e) {
      // An undecodable token cannot be used against the API either, so drop it
      // instead of leaving the app in a half-signed-in state.
      console.error("Discarding unreadable JWT:", e);
      setMe(null);
      clearToken();
      setToken("");
    }
  }, [token]);

  const api = useMemo(() => (token ? v1(token) : null), [token]);

  const handleLogin = async (u, p) => {
    const res = await login(u, p);
    if (!res?.access_token) throw new Error("Login response did not contain a token");
    writeToken(res.access_token);
    setToken(res.access_token);
  };
  const handleLogout = () => {
    clearToken();
    setToken("");
  };

  if (!authed) return <Login onLogin={handleLogin} />;

  return (
    <div className="container">
      <header className="header">
        <h1>Fractal CPU Loader (Web)</h1>
        <div className="userbox">
          <span>{me ? `${me.username} (${me.role})` : "…"}</span>
          <button onClick={handleLogout}>Logout</button>
        </div>
      </header>

      <section className="card">
        <h2>Generate Fractal</h2>
        <GenerateForm api={api} />
      </section>

      <section className="card">
        <h2>Your Tasks</h2>
        <TaskList api={api} role={me?.role} />
      </section>

      <footer className="footer">
        <small>API: {import.meta.env.VITE_API_BASE_URL}</small>
      </footer>
    </div>
  );
}
