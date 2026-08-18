import "dotenv/config";
import { createApp } from "./app.js";

const PORT = Number(process.env.PORT || 8000);

createApp().listen(PORT, () => console.log(`API on http://127.0.0.1:${PORT}`));
