# Bisita Ormoc (MERN + Tailwind)

## Backend
cd Backend
npm install
cp .env.example .env     (then set your MongoDB connection string, JWT_SECRET, and admin account)
npm run dev              -> http://localhost:5000

The configured admin account is created on first startup when `ADMIN_EMAIL`, `ADMIN_USERNAME`,
and `ADMIN_PASSWORD` are set. Existing super-admin accounts are migrated to the admin role.
Admins can manage user account status; Notifications, Support inbox, and Photo approval are
presentational sections for now.

New accounts must verify their email before signing in. To send verification messages with Gmail,
copy `Backend/.env.example` to `Backend/.env` if one does not exist; otherwise add the `SMTP_*`
settings from that example to the existing file. Enable 2-Step Verification on the sender Gmail
account and create a Google App Password for `SMTP_PASSWORD`; do not use your normal Gmail password.
Keep these settings private, never commit `.env`, and restart the backend after configuring them.
Verification links expire after 24 hours.

The map requests animated, road-following walking and driving routes from the local router in
`Routing/`. Follow [Routing/README.md](./Routing/README.md) to build the Philippines-wide road
graph and start the service on `http://localhost:5002`; port 5001 is used by the Bisita API. The
Vite development server proxies `/routing` requests to the router. Set `VITE_ROUTING_API_URL` in
`Frontend/.env` to use another local address. The map supports destinations across the Philippines
and shows up to three route choices when available. It does not fall back to an approximate route
if local road data is unavailable or disconnected.

## Frontend
cd Frontend
npm install
npm run dev              -> http://localhost:5173
The sign-in, welcome, and account-creation pages show a rotating three-photo Ormoc slideshow.
