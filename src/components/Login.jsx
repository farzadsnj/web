import React, { useState } from "react";
import { apiErrorMessage } from "../api";

export default function Login({ onLogin }) {
  const [username, setU] = useState("bob");
  const [password, setP] = useState("bob123");
  const [err, setErr] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    try {
      await onLogin(username, password);
    } catch (e) {
      console.error("Login failed:", e);
      setErr(await apiErrorMessage(e, "Login failed."));
    }
  };

  return (
    <div className="center">
      <form className="login" onSubmit={submit}>
        <h2>Sign in</h2>
        <label>Username</label>
        <input value={username} onChange={(e) => setU(e.target.value)} />
        <label>Password</label>
        <input type="password" value={password} onChange={(e) => setP(e.target.value)} />
        {err && <div className="error">{err}</div>}
        <button type="submit">Login</button>
        <div className="hint">
          Try <code>alice/alice123</code> (admin) or <code>bob/bob123</code> (user)
        </div>
      </form>
    </div>
  );
}
