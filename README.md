# ClassMaster web

One React app for everyone at the school. It replaces the two Flutter apps of
[classroom_management_mobile](https://github.com/Vireak-HTML/classroom_management_mobile) in the browser
and uses the same Laravel API and Supabase database. The role of the account decides what opens after signing in:

| Role | What they get | Addresses |
| --- | --- | --- |
| School Director, Branch Manager | The management portal | `/#/director/…` |
| Teacher, student | The school app: tabs at the bottom on a phone, a menu at the side on larger screens | `/#/teacher/…`, `/#/student/…` |

React 19 (JavaScript and JSX), Tailwind CSS 4, React Router, TanStack Query, Vite.

## Run it

Needs Node 22 or later.

```sh
npm install
cp .env.example .env
npm run dev          # http://localhost:5173
```

`VITE_API_BASE_URL` in `.env` is the API to use. **`.env.example` names the live API, so what you change there is
real school data.** For development, run the `Backend` of the other repository with a database of its own and
set `VITE_API_BASE_URL=http://127.0.0.1:8000`.

`npm run dev` passes requests on to the API, so it works without any CORS settings.

| Command | |
| --- | --- |
| `npm run build` | Builds the site into `dist` |
| `npm run lint` | ESLint |
| `npm test` | Unit tests |

## Put it online

The site is static. `render.yaml` describes it for Render (New > Blueprint); any other static host works too.
`VITE_API_BASE_URL` is needed when the site is **built**.

The API only answers websites it knows. In the environment of the **API** service on Render, set:

| Variable | Value |
| --- | --- |
| `CORS_ALLOWED_ORIGINS` | Add the address of the new site, separated by a comma: `https://classmaster-management-web.onrender.com,https://YOUR-SITE.onrender.com` |
| `FRONTEND_URL` | `https://YOUR-SITE.onrender.com`, once emails should link to the new site |

Without the first one, the site shows "Can't reach ClassMaster" when signing in.

## Where things are

| Folder | |
| --- | --- |
| `src/app.jsx` | All addresses, and who may open them |
| `src/api` | Requests to the API, the session |
| `src/auth` | Signing in and up, passwords, two-step verification |
| `src/portal` | Pages of Directors and managers |
| `src/school` | Pages of teachers and students |
| `src/ui` | Buttons, fields, dialogs and tables that both sides use |
| `src/lib` | Dates, texts, rules and form checks |
| `src/index.css` | Colors and text sizes, for both sides and for dark mode |

The pages only hide what someone may not do. The API checks every request again.
