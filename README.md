# Fractal CPU Loader

## Security / configuration

Copy `.env.example` and `server/.env.example` to `.env` files before running
the frontend and server. Set a random `JWT_SECRET` of at least 32 characters,
and provide `AUTH_USERS` as a JSON map of usernames to `admin` or `user` roles
with `scrypt:<saltHex>:<hashHex>` password hashes. Generate a hash with:

```sh
cd server
npm run hash-password -- 'your-password'
```

Never commit `.env` files, JWT secrets, or password hashes. Use
`CORS_ORIGINS` for a comma-separated list of allowed frontend origins.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
