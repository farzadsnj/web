import jwt from "jsonwebtoken";

export const USERS = {
  alice: { password: "alice123", role: "admin" },
  bob:   { password: "bob123",   role: "user"  }
};

if (process.env.NODE_ENV === "production" && !process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET must be set in production");
}

const JWT_SECRET = process.env.JWT_SECRET || "dev-secret";
const JWT_EXP_MINUTES = Number(process.env.JWT_EXP_MINUTES || 60);
if (!Number.isFinite(JWT_EXP_MINUTES) || JWT_EXP_MINUTES <= 0) {
  throw new Error(`JWT_EXP_MINUTES must be a positive number, got "${process.env.JWT_EXP_MINUTES}"`);
}

export function issueToken(username, role) {
  return jwt.sign({ sub: username, role }, JWT_SECRET, { algorithm: "HS256", expiresIn: `${JWT_EXP_MINUTES}m` });
}

export function requireAuth(req, res, next) {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Missing token" });
  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch (e) {
    if (e.name === "TokenExpiredError") return res.status(401).json({ error: "Token expired" });
    if (e.name === "JsonWebTokenError") return res.status(401).json({ error: "Invalid token" });
    return next(e);
  }
  req.user = { username: payload.sub, role: payload.role };
  next();
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") return res.status(403).json({ error: "Admin only" });
  next();
}
