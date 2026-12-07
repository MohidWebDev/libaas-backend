# Libaas Backend

## Setup

Install dependencies:

```bash
npm install
```

Set `MONGO_URI`, `PORT`, and `JWT_SECRET` in `.env`. The default MongoDB URI expects a local MongoDB instance.

To enable the admin dashboard, set a unique `ADMIN_EMAIL`, an `ADMIN_PASSWORD` of at least 12 characters, and a unique `JWT_SECRET` of at least 32 characters in `.env`. The configured admin account is created when the server starts; no default admin credentials are provided. Do not use the demo customer email as the admin email or keep the scaffold's `changeme` JWT secret.

## Run

Start in development mode with automatic restarts:

```bash
npm run dev
```

Start normally:

```bash
npm start
```

The health endpoint is available at `http://localhost:5000/api/health`.
The admin dashboard is available at `http://localhost:5173/admin` after signing in with the configured admin account.

Dashboard order and client figures use the app's current in-memory data. They reset when the backend restarts; inventory and fitting bookings are not tracked yet.
