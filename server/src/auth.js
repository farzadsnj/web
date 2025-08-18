import jwt from "jsonwebtoken";

export const USERS = {
  alice: { password: "alice123", role: "admin" },
  bob:   { password: "bob123",   role: "user"  }
};

const JWT_SECRET = process.env.JWT_SECRET || "dev-secret";
const JWT_EXP_MINUTES = Number(process.env.JWT_EXP_MINUTES || 60);

export function issueToken(username, role) {
  return jwt.sign({ sub: username, role }, JWT_SECRET, { algorithm: "HS256", expiresIn: `${JWT_EXP_MINUTES}m` });
}

export function requireAuth(req, res, next) {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Missing token" });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = { username: payload.sub, role: payload.role };
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") return res.status(403).json({ error: "Admin only" });
  next();
}
