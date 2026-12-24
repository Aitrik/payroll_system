# Payroll frontend

React 19, Vite, Tailwind 4, shadcn/ui, TanStack Query and Table, React Hook Form and Zod.

```
npm run dev:api     # backend, http://localhost:4000 (from the project root)
npm run dev:web     # this app, http://localhost:5173
npm run test:web
```

`VITE_API_URL` sets the backend address; see `.env.example`. The backend's `CORS_ORIGIN` must match this app's address.

## Where things go

```
src/
  app/        start-up, router, page guards, sidebar and layout
  config/     routes, menu, permissions, environment
  features/   one folder per area: auth, employees, payroll, deductions, logins, business, ...
  shared/     reusable parts that know nothing about payroll features
    components/     DataTable, Page, FormDialog, StatCard, charts, form fields...
    components/ui/  shadcn/ui building blocks
  store/      display preferences only (theme, collapsed menu)
  themes/     colours for light and dark; change the look here
```

Inside a feature: `pages → components → hooks → service → api`. Each layer calls only the next one.

- `api/` makes requests and checks every reply against `schemas/`.
- `service/` holds plain logic without React, so it can be unit tested.
- `hooks/` connects services to TanStack Query. Keys are in `queries/`.
- `index.ts` lists what other features may use.

## Rules (`npm run lint` checks the first two)

- Import another feature through its `index.ts`, never its inner files. Only the router opens pages directly.
- `shared/` never imports from `features/`.
- Ask for permissions (`useCan`), never role names. The menu hides pages, but the backend is what protects data.
- Use colour names such as `bg-card` or `text-muted-foreground`, not fixed colours.
- The app's name is `APP_NAME` in `config/app.ts`, and also in `index.html`.
- Anything that deletes goes through `ConfirmDialog`.

## Adding a page

Add its path in `config/routes.ts` (with a permission if needed), its menu item in `config/navigation.ts`, and its page in `app/router/router.tsx`.

## Differences from the reference guide

The guide was written for Next.js. The backend already keeps sign-in tokens in httpOnly cookies, so there is no login gateway or token service here, and the signed-in user is kept in TanStack Query instead of a separate store.
