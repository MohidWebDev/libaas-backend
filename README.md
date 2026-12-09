# Libaas Backend

## Setup

Install dependencies:

```bash
npm install
```

Set `MONGO_URI`, `PORT`, `JWT_SECRET`, `FRONTEND_URL`, and the Cloudinary credentials in `.env`. `MONGO_URI` can point to MongoDB Atlas or a local MongoDB instance.

Set `ADMIN_EMAIL` and an `ADMIN_PASSWORD` of at least 12 characters to create the administrator on first startup. `JWT_SECRET` must be unique and at least 32 characters. Do not use the scaffold's `changeme` secret.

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
Order fulfillment is available at `http://localhost:5173/admin/orders`. Admins can search and filter orders, review order and customer details, and update the fulfillment stage.
User management is available at `http://localhost:5173/admin/users`. Admins can search accounts, review client profiles, and manage user roles.
Product management is available at `http://localhost:5173/admin/products`. Admins can add, edit, archive, and restore catalog items; stock is optional and is enforced during cart and checkout when a quantity is set.
Product images can be uploaded as JPEG, PNG, or WebP (up to 4 MB each, five per product). They are stored in Cloudinary; product records, users, carts, and orders are stored in MongoDB.

The initial catalog is inserted into MongoDB on first startup. Product inventory and order creation use MongoDB transactions, so use a MongoDB replica set such as Atlas. Products without a stock quantity are treated as made-to-order/untracked. Fitting bookings are not tracked.

## Deploy to Vercel

Import the backend repository as its own Vercel project (Root Directory `./`; use `libaas-backend` only if deploying from a monorepo). Vercel detects the exported Express app in `src/app.js`. Add these Production environment variables in the Vercel project settings:

- `MONGO_URI`
- `JWT_SECRET`
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`
- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY`
- `CLOUDINARY_API_SECRET`
- `FRONTEND_URL` (the deployed frontend origin, without a trailing slash; comma-separate any additional allowed origins)

Deploy the backend, then use its deployment URL plus `/api` as `VITE_API_URL` in the frontend Vercel project. Set `FRONTEND_URL` to the frontend's production URL and redeploy the backend if needed. Never commit `.env` or paste secret values into source files.
