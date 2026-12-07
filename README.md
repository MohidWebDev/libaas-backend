# Libaas Backend

## Setup

Install dependencies:

```bash
npm install
```

Set `MONGO_URI`, `PORT`, and `JWT_SECRET` in `.env`. The default MongoDB URI expects a local MongoDB instance.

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
