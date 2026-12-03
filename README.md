# Tibbi Orbit: Login, Home Page and Administration (FRD v1.3)

A clickable prototype of everything in **HIS Functional Requirements v1.3 – Login, Home Page and Administration** (issued 4 November 2026). It maps to SOW V4 **Module 13 Hospital administration**, plus the login and home page.

- Plain HTML, CSS and JavaScript. No build step and no backend.
- Demo data lives in the browser (`localStorage`). "Reset demo data" in the sidebar restores it.
- English and Arabic (right-to-left), light and dark mode.
- One sidebar for navigation (context, search, Administration screens, language, theme, screen map and your profile), hover states, instant tooltips and light motion.

## Open it

Online: <https://dhruv-p081.github.io/his-html/frd-v1.3/login.html?demo=1> (published from this branch into the `frd-v1.3/` folder of `main`).

## Run it locally

```sh
./serve.sh          # then open http://localhost:8765/login.html?demo=1
./serve.sh 9000     # another port
```

`serve.sh` only needs Python 3. Opening `login.html` straight from the folder also works.

## Testing

`TESTING.md` starts with the **Client demo: Aayush hospital** walkthrough, then a step-by-step tester script for people and access: HR employee, user, role, access assignment, first sign-in, block, unlock, reset, HR separation, disable and the delete rules. Its section "Start from a new company" sets up a brand-new company end to end (with Master Data for accounts and clinics) and has a field-by-field checklist.

## Demo accounts

For the client demo use `aayush` / `12345678`: the handed-over Aayush hospital (see the top of `TESTING.md`). The password for every other account is `Orbit@2026!`. For MFA, any 6 digits work. The sign-in page shows no account names (FRD 2); open `login.html?demo=1`, or click "Prototype: show demo accounts", to list them as quick sign-in buttons. If an account gets locked after wrong passwords, use "Reset demo data" in the same box.

| Login | Shows |
|---|---|
| `aayush` / `12345678` | **Client demo.** Hospital Super Admin of the handed-over hospital Aayush (company `AAYUSH`, branch Aayush Main Hospital, department Administration). Every Administration screen and action, but only Aayush data. No MFA, no approval rule. First in Quick sign-in. |
| `demo` | Every screen and action. Best for a walkthrough. |
| `sara.mutairi` | System administrator with three contexts (context screen). MFA. |
| `omar.haddad` | Branch administrator at Hawalli. |
| `layla.hussain` | Auditor: reports and audit, read only. |
| `khalid.rashidi` | Doctor: no administration rights, so admin screens show Access denied. |
| `fatima.kandari` / `Temp#4821` | First login: must set a new password. |
| `bilal.qureshi` | Valid account with no current access (assignment starts later). |
| `reem.fadhli`, `rajesh.kumar` | Blocked and locked accounts: generic sign-in error. |

## Screens and FRD sections

| Screen | File | FRD v1.3 |
|---|---|---|
| Login, first login, MFA, forgot password | `login.html` | 2 Login screen (LOG) |
| Context selection | `context.html` | 1, 3 (company, branch, department, warehouse context) |
| Home page, change password | `home.html` | 3 Home page (HOM) |
| Administration hub | `admin.html` | 4 Shared administration behavior (ADM) |
| Company and branch master | `companies.html` | 5 (ORG) |
| Entity Rule Screen | `entity-rules.html` | 6 (RUL) |
| Department master and finance account mapping (side panel "Finance accounts" and the Edit form) | `departments.html` | 7, 7A (DEP) |
| Warehouse master | `warehouses.html` | 7 (WH) |
| Master data (demo feed): stands in for Finance (chart of accounts), the clinic catalogue and the profile catalogues (spoken languages, profile services, classifications), with "Add standard accounts" and "Add standard clinics" for a new company | `masterdata.html` | 7A (DEP account and clinic lists), 9A (USR-18); SOW Module 11 in production |
| Role master and module rights (two-pane editor with presets) | `roles.html`, `role-editor.html` | 8, 8A (ROL) |
| User master and user profile | `users.html`, `user.html` | 9, 9A (USR) |
| HR employees (demo feed): stands in for the HR module so testers can add employees, set leaving dates and separations | `employees.html` | 9A (USR-09 to USR-15); SOW Module 12 in production |
| User access mapping | `access-mapping.html` | 10 (MAP) |
| Administration reports | `reports.html`, `report.html` | 12, 13 (RPT, REP) |
| Audit log | `audit.html` | 4, 13 (AUD) |
| Access denied | `access-denied.html` | HOM-05 |
| Screen map | `index.html` | – |

This is a client UI demo of **FRD v1.3 only**. Home, the sidebar and search show only the Administration module. The other SOW V4 modules appear only in the role and access catalogue (FRD 8A), because the client will deliver their FRDs one by one.

## Adding the next module FRD

1. Build the module's pages (same shell: `UI.page({ opt, title, ... })`).
2. In `assets/data.js`, give the module its `home` and each screen its `page`, and remove it from the "FRD v1.3 scope" block that sets `frdScope = false`.
3. Grant the screens to the demo roles, and add the screen to this README and to `index.html`.

The module then appears on Home, the sidebar and search automatically.

## Notes

- This is a design and flow prototype. In production, security is enforced by the server, Keycloak and the database, never by the page.
- Items the FRD marks as "Decision required" use the proposed baseline and show a short note on screen.
- Open points to confirm with the client: DEP-04 vs DEP-11/12 placeholder values, 13 suggested reports vs the SOW allowance of 10, the HR head-of-department feed, the Day Case to IPD accounts rule, historical (as-of) reports, MFA exemption for the demo role, and a review of the Arabic text by an Arabic speaker.
