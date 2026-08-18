import React, { useState } from "react";

export default function Login({ onLogin }) {
  const [username, setU] = useState("");
  const [password, setP] = useState("");
  const [err, setErr] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    try {
      await onLogin(username, password);
    } catch {
      setErr("Invalid credentials or server unreachable.");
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
      </form>
    </div>
  );
}
