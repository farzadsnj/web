import React, { useEffect, useMemo, useState } from "react";
import { login, v1 } from "./api";
import Login from "./components/Login";
import GenerateForm from "./components/GenerateForm";
import TaskList from "./components/TaskList";

export default function App() {
  const [token, setToken] = useState(localStorage.getItem("jwt") || "");
  const [me, setMe] = useState(null); // { username, role } decoded from JWT payload (optional)
  const authed = !!token;

  useEffect(() => {
    if (!token) return setMe(null);
    try {
      const payload = JSON.parse(atob(token.split(".")[1]));
      setMe({ username: payload.sub, role: payload.role });
    } catch {
      setMe(null);
    }
  }, [token]);

  const api = useMemo(() => (token ? v1(token) : null), [token]);

  const handleLogin = async (u, p) => {
    const res = await login(u, p);
    localStorage.setItem("jwt", res.access_token);
    setToken(res.access_token);
  };
  const handleLogout = () => {
    localStorage.removeItem("jwt");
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
