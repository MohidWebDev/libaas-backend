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
Order fulfillment is available at `http://localhost:5173/admin/orders`. Admins can search and filter orders, review order and customer details, and update the fulfillment stage.
User management is available at `http://localhost:5173/admin/users`. Admins can search accounts, review client profiles, and manage user roles.
Product management is available at `http://localhost:5173/admin/products`. Admins can add, edit, archive, and restore catalog items; stock is optional and is enforced during cart and checkout when a quantity is set.
Product images can be uploaded as JPEG, PNG, or WebP (up to 5 MB each, five at a time); files are saved under the ignored `uploads/` directory.

Product catalog changes, stock, dashboard order data, and client data currently use in-memory storage and reset when the backend restarts. Uploaded image files persist locally, but the catalog records referencing them do not. Products without a stock quantity are treated as made-to-order/untracked. Fitting bookings are not tracked.
