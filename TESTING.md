# Client demo: Aayush hospital

The demo has a ready "handed-over" hospital. In real life each hospital gets its own system: the developer sets it up and hands over one first Super Admin login (FRD SCP-04). From then on the hospital's super admin builds everything inside it. Use this to show exactly that.

**Sign in:** open `login.html?demo=1` and click the first button in **Quick sign-in**, "Aayush · Hospital Super Admin" (or type `aayush` and `12345678`). No MFA and no password change on the first sign-in. Chrome may show its own message that `12345678` was found in a data breach and suggest changing it: that is the browser's password manager, not the prototype. Close it and carry on (or turn off Chrome's password manager for the demo).

**What is already there:** the company **Aayush** (code `AAYUSH`), one branch **Aayush Main Hospital** (`MAIN`), one department **Administration** (`ADM`), the standard chart of accounts and the standard clinics for Aayush (demo Master Data), the role **Hospital Super Admin** (every Administration screen and action, for Aayush only) and the user `aayush`. Nothing else. There is no change-approval rule for Aayush, so every change applies at once.

**What you never see as aayush:** the other demo hospitals (Tibbi Health, Al Noor, Gulf Care), their branches, departments, warehouses, employees, users, roles, accounts, clinics, rule versions, report rows or audit events. Only shared System items show (the screen catalogue, the shared System roles Access Administrator and Auditor, the system rule defaults and the profile catalogues).

| Step | Do this | Expect |
|---|---|---|
| 1. Sign in | `aayush` / `12345678` | Home with context Aayush / Aayush Main Hospital / Administration. Home, Administration, search (Cmd+K) and the context box show only Aayush. |
| 2. Company and branch | **Company and Branch Master**: open Aayush, **Edit** (contact, phone, logo). **Branches** > **New branch** "Aayush City Clinic". **Entity Rule Screen**, scope = Aayush City Clinic, Idle timeout > **New version** (for example 10) | The company list has only Aayush (no **New company**: that is for the developer). The branch is saved. The rule override is Active at once. |
| 3. Departments and warehouse | **Department Master** > **New department**: Cardiology (Clinical, OPD and IPD, the 4 finance accounts, clinics Cardiology and Internal Medicine), then Pharmacy. Also an Administration department for the City Clinic (needed for step 9). **Warehouse Master** > "Main Store" at Aayush Main Hospital | Account and clinic lists offer only the Aayush accounts and clinics. |
| 4. HR employees | **HR Employees (demo feed)** > **Add employee**: a doctor (Cardiology, Head of department for Cardiology) and a pharmacist (Pharmacy). Open Cardiology in Department Master, **Use HR value** | The doctor is head of Cardiology ("From HR"). |
| 5. Users | **User Master** > **New user**: Employee users for the doctor and the pharmacist (**Temporary password by SMS**), and a Non Employee user | A window shows the temporary password. Write down the doctor's. |
| 6. Roles | **Role Master** > **New role** "Aayush Doctor" (Company, Aayush). In the editor, Administration: View on Department Master, Warehouse Master and Administration Reports. **Save**, then **Activate** on Role Master. Try **Copy role** and change a right | Saved at once ("Saved. n screens changed"), no approval. |
| 7. Access | **Access Mapping** > **Grant access**: doctor > Aayush / Aayush Main Hospital / Cardiology / clinic Cardiology > Aayush Doctor, default. Then the pharmacist > Pharmacy with warehouse Main Store | "Access granted", Active at once. |
| 8. Doctor signs in | Log out. Sign in as the doctor with the temporary password, set a new password (12 or more characters) | Home shows only Department Master, Warehouse Master and Administration Reports. Typing `users.html` gives Access denied. Log out and sign in as `aayush` again. |
| 9. Second branch | **Access Mapping** > **Grant access** to `aayush` himself at Aayush City Clinic / its Administration department with Hospital Super Admin. Then the context box > **Switch context** > Aayush City Clinic | Works at once (no approval). At the next sign-in aayush chooses one of his two contexts. |
| 10. Reports and audit | **Administration Reports** (RPT-01, 02, 03, 04, 14) and **Audit Log** | Only Aayush rows: the new branches, departments, warehouse, users, roles and grants, and every change made above. |
| 11. Lifecycle | On a user: **Block**, **Unblock**, **Disable**. **Delete** an unused user, department or role (a used one says "Cannot delete"). In HR Employees record a leaving date of **Yesterday** for the doctor | The doctor's account becomes Inactive and can no longer sign in. |

Passwords for new accounts follow the policy (12 or more characters); the handed-over `12345678` is the developer's starting password. "Reset demo data" brings Aayush back to its handed-over state.

# Tester guide: people and access, end to end

This guide walks through the whole life of a staff account in the prototype: an HR employee, a user, a role, an access assignment, the first sign-in, and the administrator actions that follow (block, unlock, reset password, HR separation, disable, delete). It follows FRD v1.3 sections 2 (Login), 3 (Home), 8 (Roles), 9 (Users), 10 (Access mapping) and 14 (UAT). To build a new company from scratch and test every field, see **Start from a new company** and the **Field-by-field checklist** at the end.

Allow about 30 minutes. Every change is saved in your browser, so you can stop and continue later.

## Before you start

- Open `login.html?demo=1` (locally: `./serve.sh`, then <http://localhost:8765/login.html?demo=1>).
- To start from clean data, click **Reset demo data** in the "Quick sign-in" box on the sign-in page (or the circular arrow at the bottom of the sidebar). This removes every change and signs you out.
- The prototype keeps its data in this browser only. Another browser or a private window starts with its own copy.

| Account | Password | Use it for |
|---|---|---|
| `demo` | `Orbit@2026!` | Administrator for the whole walkthrough. No MFA. |
| `sara.mutairi` | `Orbit@2026!`, then any 6 digits for MFA (not `000000`) | System administrator with MFA and three contexts. |
| `omar.haddad` | `Orbit@2026!`, MFA any 6 digits | Branch administrator (limited rights). |
| `fatima.kandari` | `Temp#4821` | A ready-made first-login account. |
| The user you create in step 2 | The temporary password shown when you create it | The new staff member. |

## 1. Create an HR employee

In production employees come from the HR module. The screen **HR Employees (demo feed)** stands in for that feed so you can create one.

1. Sign in as `demo`. You land on Home.
2. In the sidebar, under Security, open **HR Employees (demo feed)**. You see an orange note: "Demo only: in the live system this data comes from the HR module."
3. Click **Add employee**. Enter a full name (for example *Nadia Rahman*), a job title, a branch (*Tibbi Salmiya Hospital*), a department (*Paediatrics*) and education. The reference (for example `E-1015`) is suggested. Click **Add employee**.
4. **Expect:** a green message, the new employee at the top of the list with HR status **Active** and "No user", and the "No user yet" counter up by one.
5. Optional: click the pencil to edit the job title. The change shows at once and stays after a page reload.

## 2. Create users

1. Open **User Master** and click **New user**. Leave **Employee** selected.
2. In **HR employee**, pick the employee from step 1. **Expect:** the display name fills in and cannot be edited, and a blue box shows the reference, education, HR status and last sync "From HR (read-only)".
3. Check the login (for example `nadia.rahman`), add an email and a mobile number, and set **Activation** to **Temporary password by SMS**. Click **Next**, **Next**, then **Create user**.
4. **Expect:** a window "User nadia.rahman created" with a "Prototype only" box showing the **temporary password** (for example `Temp#1234`). Write it down. The account is **Pending activation** and has **no access**.
5. Click **Back to users**: the list shows the new user. (Or click **Add access now** to go straight to step 4.)
6. Create a second user: **New user**, choose **Non Employee**, type a login and display name (both editable now), an email, and keep **Activation link by email**. **Expect:** the window offers "Open the activation link" instead of a password. Do not use this account; you will delete it in step 7.
7. Back in **HR Employees (demo feed)**, the employee now shows the linked user.

## 3. Create a role

1. Open **Role Master** and click **Copy role**. Pick **BR_ADMIN · Branch Administrator** as the source, give a code (for example `COORD`) and a name, and click **Create copy**.
2. **Expect:** the role editor opens. The role is new and **inactive**.
3. In the left list choose **Administration**. Click action pills to tick rights, for example Department Master **Print** and Audit Log **View**. Ticking any action also ticks View. You can also use the module presets (No access, View only, Standard, Full).
4. Click **Save** at the bottom, enter a reason and click **Save and apply**. **Expect:** "Saved. n screens changed." Ordinary rights on an ordinary role save at once; privileged rights (Approve, Admin access, security screens) or a privileged role go to another administrator for approval instead.
5. Click **Edit details** and rename the role. Save.
6. Go back to **Role Master**. On your role's row, click the green tick (**Activate**), give a reason. **Expect:** the badge changes to Active and the "Active" counter goes up. Try **Deactivate** (red circle) and **Activate** again.
7. Delete check: create a **New role**, go back to Role Master, and click its red bin. With a reason, it is deleted. On a role that is in use (for example Branch Administrator) the bin shows "Cannot delete this role" with the reasons and offers **Deactivate instead**. Protected roles have no bin.

## 4. Give the user access

1. Open the user (User Master, click the row) and the **Access** tab, then **Add assignment**. (Access Mapping > **Grant access** does the same and lets you pick the user.)
2. **Context:** Company *TBH*, Branch *Tibbi Salmiya Hospital*, Department *Paediatrics*, Clinic *Paediatrics*, Warehouse *Main Store Salmiya*. Click **Next**.
3. **Role and dates:** pick your new role. Keep **Effective from** today (dates are inclusive). Tick **Make this the user's default context**. Click **Next**.
4. **Review:** enter a reason and click **Grant access**. **Expect:** "Access granted", one row in the Access tab, the tab count shows 1, and the header shows the primary context.
5. Delete check: add a second assignment with **Effective from** in the future. Its red bin deletes it (it never started). The bin on the first assignment says "Cannot delete this assignment" (it has started) and offers **Revoke instead**.

## 5. Sign in as the new user

1. Open your name at the bottom of the sidebar and choose **Log out**.
2. On the sign-in page, enter the new login and the temporary password. (With `?demo=1`, the box "New accounts (temporary password)" also has a button for it.)
3. **Expect:** "Set a new password". Choose one of at least 12 characters that does not contain the login, confirm it and save.
4. **Expect:** with one context you go straight to Home; with more than one you choose a context first.
5. **Expect on Home and in the sidebar:** only Administration with the screens of your role (for example Department Master, Warehouse Master, Company and Branch Master, Administration Reports, Audit Log). No User Master, Role Master, Access Mapping or HR Employees.
6. Type `users.html` in the address bar. **Expect:** the Access denied page.

## 6. Administrator actions

Sign in as `demo` again and open the new user.

| Action | How | Expect |
|---|---|---|
| Block | **Block**, reason | Red "Blocked" badge and note. Signing in as the user gives the generic error. |
| Unblock | **Unblock**, reason | Status returns to Active. |
| Lock and unlock | Sign out, enter a wrong password five times for the user, sign in as `demo` | User shows **Locked**; **Unlock**, reason, makes it Active. |
| Reset password | **Reset password**, choose the channel, reason | A "Prototype only" link. Sign out, open the link, set a new password, then sign in with it. |
| HR separation | **HR Employees (demo feed)**, user-x icon on the employee, **Yesterday** (or **Ends now**), reason, **Save separation** | "1 linked user was deactivated now". The user shows Inactive "Deactivated by HR separation" and cannot sign in. A future date (for example **In 7 days**) keeps access until midnight after that day. If the user is signed in when access ends, the next page they open signs them out. |
| Rehire | Person-tick icon on the employee, reason | HR status Active. The user stays **Inactive** with "Review required" (USR-15). On the user, **Review and reactivate**, tick the review box, reason, **Reactivate**. |
| Disable | **Disable**, reason | Status Inactive, sign-in fails. **Review and reactivate** brings it back. |

## 7. Delete rules

Referenced records are never hard deleted (FRD ADM-05). Each Delete button is red with a bin icon, asks for a reason, is recorded in the Audit Log and shows a message. It appears only for people with the right permission.

| Record | Can be deleted when | Otherwise |
|---|---|---|
| HR employee | No user is linked and it is not a department head | "Cannot delete" with reasons; offers recording a leaving date |
| User | Never signed in, no assignments, never acted in the audit log, no approval requests, not a custodian or associated user | "Cannot delete this user" with reasons; offers **Disable instead** |
| Role | Never assigned, not protected, no pending change uses it | "Cannot delete this role"; offers **Deactivate instead** |
| Access assignment | Its start date is still in the future (it never authorized anything) | "Cannot delete this assignment"; offers **Revoke instead** |

Try it: delete the Non Employee user from step 2 (open it, **Delete**). Try **Delete** on the user from step 2 after it has signed in: you get the reasons instead.

## 8. MFA and other accounts

1. Sign in as `sara.mutairi`. **Expect:** a verification code step; any 6 digits work. Then choose one of her three contexts, then Home.
2. Sara (system administrator) also sees **HR Employees (demo feed)**.
3. `omar.haddad` (branch administrator) gets Access denied on HR Employees and sees no Delete on roles.

## What to look for

- Lists, counters and side panels update straight after each change and stay the same after a page reload.
- Every change asks for a reason where the FRD needs one, and appears in **Audit Log** (and on the record's History).
- No error messages in the browser console.

## Start from a new company

This walkthrough builds a complete new hospital group from nothing and uses it end to end: company, branch, finance accounts and clinics, department, warehouse, entity rule, HR employees, users, role, access, first sign-in, reports, audit, deletes and HR separation. Allow about 45 minutes. The example values are the ones the automated test uses; any realistic values work.

In production the chart of accounts comes from Finance (SOW Module 11), clinics from the clinic catalogue and employees from HR. The prototype has two demo screens that stand in for those sources: **Master Data (demo feed)** and **HR Employees (demo feed)**. Both show an orange "Demo only" note.

1. **Reset and sign in.** Click **Reset demo data**, then sign in as `demo`.
2. **Company.** Administration > **Company and Branch Master** > **New company**. Fill every field (see the checklist below), tick all four required contact fields, add two social links and a logo. To see the empty-company situation, untick **Start with standard chart of accounts and clinics (demo)**. Click **Create company**.
3. **Branch.** **New branch**, parent company = your company. Set **Timezone** to an own value (for example Asia/Kuwait while the company uses Asia/Riyadh) and keep **Language** on Inherit. Because the company requires them, phone, email, website and address are required. Click **Create branch**. **Expect:** the branch panel shows Timezone "Own value" and Language "Inherited".
4. **Department, first attempt.** **Department Master** > **New department**, choose your company. **Expect:** two orange notes: "This company has no active posting accounts yet" and "This company has no active clinics yet", each with a button **Add accounts in Master Data** / **Add clinics in Master Data**. The account and clinic lists are empty. Fill branch, code (`NEPH`), type Clinical, names, and tick OPD, IPD and Day Case. Leave the form open.
5. **Accounts.** Click **Add accounts in Master Data**. Master Data opens in a new tab on **Chart of accounts** with your company already selected. Click **Add standard accounts**, check the preview (10 accounts: 8 posting, 2 header) and click **Add**. Optionally add your own account with **Add account** (code, name, kind Revenue or Expense, Posting or Header).
6. **Clinics.** In the same tab, open **Clinics and specialties**, add your own clinic (for example `NEPH` Nephrology and Dialysis) and click **Add standard clinics**.
7. **Back to the department.** Switch back to the first tab. **Expect:** the notes are gone, the account lists show the new posting accounts (header and inactive accounts are greyed out), the clinic list shows the new clinics, and what you typed is still there. Link two clinics, choose the four accounts, tick Flag A and B, enter Flag C and a description, and click **Create department**. **Expect:** the side panel shows Finance accounts "Complete".
8. **Warehouse.** **Warehouse Master** > **New warehouse** in the new branch: code, name, type, category, location, custodian, flags and description.
9. **Entity rule.** **Entity Rule Screen**, scope = the new branch, open **Idle timeout**, **New version**, value 10, reason, **Preview** and confirm. **Expect:** the branch override is Active.
10. **HR employees.** **HR Employees (demo feed)** > **Add employee** for a doctor (branch = new branch, department = NEPH, **Head of department for** = NEPH, education) and for a nurse.
11. **Head of department.** Open the department in Department Master. **Expect:** "HR designates Dr. ... as head of this department" with **Use HR value**. Click it. **Expect:** the head shows with "From HR".
12. **Master data for profiles.** In **Master Data**, add a spoken language (for example Kurdish), a profile service (Haemodialysis review) and a classification. Deactivate one service.
13. **Users.** **User Master** > **New user**: an Employee user for the doctor (activation **Temporary password by SMS**; note the temporary password), one for the nurse, and a Non Employee visiting doctor (home branch = new branch, **Activation link by email**). On the doctor's **Profile** tab set classification, Admitting doctor, Show on mobile app, languages (including the new one), services (the deactivated one cannot be ticked), Flag A and C, then **Save profile**; upload a photo and a signature.
14. **Role.** **Role Master** > **Copy role**, source Branch Administrator, scope Company, owning company = your company. In the editor tick for example Department Master Print, Audit Log View, Warehouse Master Add, Administration Reports View; **Save** with a reason. Back in Role Master, **Activate** it.
15. **Access.** **Access Mapping** > **Grant access**: the doctor; company, branch, department, clinic NEPH, warehouse; your role; Effective from today, an end date, **default context**; reason. For the nurse use the **Access** tab on her user.
16. **First sign-in.** Log out, sign in as the doctor with the temporary password, set a new password. **Expect:** Home with the new branch as context; only the screens of your role; `users.html` and `masterdata.html` show Access denied. Log out.
17. **Associated users.** As `demo`, open the nurse's **Associated users** tab and add the doctor (a doctor who has not activated the account yet cannot be picked).
18. **Reports.** **Administration Reports**: RPT-14 (search NEPH) shows the four accounts, the HOD and the clinics; RPT-01, RPT-02, RPT-03, RPT-04 and RPT-13 show the new branch, department, warehouse, grants, role and doctor profile.
19. **Audit.** **Audit Log**, search your company code: every step above has an event (company, branch, accounts, clinics, catalogues, department, HOD, employees, users, profile, role, access, associations).
20. **Deletes.** Try **Delete** on: a never-used account or clinic in Master Data (deleted), a mapped account or linked clinic ("Cannot delete", used by the department), the department, warehouse, branch and company ("Cannot delete" with what uses them), an unused second department (deleted), the visiting doctor who never signed in (deleted), the doctor's HR record ("Cannot delete": linked user and head of department).
21. **HR separation.** In HR Employees, record a leaving date of **Yesterday** for the doctor. **Expect:** the user becomes Inactive, sign-in fails, and the department panel warns that the head of department is Separated.
22. **One-click setup.** Create a second company with **Start with standard chart of accounts and clinics (demo)** ticked. **Expect:** "Demo data: 10 accounts and 9 clinics added", and its department form has accounts and clinics straight away.

## Field-by-field checklist

| Screen and field | What it does | FRD rule | Expect |
|---|---|---|---|
| **Company** Code | Unique system-wide, letters, digits, hyphen, underscore | ADM-03, ORG-02 | Duplicate (trimmed, any case) is rejected; fixed once a branch uses it (ADM-04) |
| Company name (English, Arabic), legal name, registration reference, contact person, description | Identity of the legal entity | ORG-08 | Shown in the side panel and RPT-01 |
| Logo | PNG or JPEG up to 300 KB | – | Preview in form and list |
| Default timezone and language | Defaults for branches | ORG-06, ORG-07 | Changing them later shows which inheriting branches change |
| Required contact fields | Makes phone, email, website, address required for the company and its branches | ORG-08 | Missing required field shows an inline error |
| Phone, email, website, address, social links | Contact data; email and URL formats checked | ORG-03, ORG-09 | Bad email or URL rejected; changes audited with before and after (ORG-10) |
| Start with standard chart of accounts and clinics (demo) | Demo only: adds 10 accounts and 9 clinics | – | Toast with the counts; untick for an empty company |
| **Branch** Parent company | Owning company; fixed once used | ORG-04 | Only active companies are offered (ORG-03) |
| Code, site type, names, registration, description | Identity of the site | ORG-02, ORG-08 | Code unique within the company |
| Timezone, Language | Inherit or own value | ORG-06 | Panel shows "Inherited" or "Own value" |
| **Master Data** Chart of accounts: company, code, name, kind, account type, status | Demo stand-in for Finance | DEP-05, DEP-06 | Code unique per company. Revenue accounts appear only in revenue selectors, expense only in expense selectors. Header and inactive accounts cannot be selected |
| Add standard accounts | Starter set for the chosen company | – | Preview of what is added; existing codes skipped |
| Clinics and specialties: company, code, name, status | Demo stand-in for the clinic catalogue | DEP-10 | Only the company's active clinics can be linked to a department |
| Spoken languages, profile services, classifications | Catalogues for the user profile | USR-18, USR-22 | New entries appear on the profile; inactive ones cannot be newly selected |
| Edit, Deactivate, Delete | Maintain entries | ADM-04, ADM-05 | Used entries: code (or name), kind and type are fixed and Delete says "Cannot delete"; deactivate instead |
| **Department** Company, branch | Owning branch | DEP-01, DEP-02 | Fixed once used in access |
| Code, names, type | Identity; type Admin or Clinical | ADM-03, DEP-04, DEP-11 | Changing the type asks you to review the four accounts |
| Care setting OPD, IPD, Day Case | Decides which accounts are required | DEP-07, DEP-12 | OPD needs both OPD accounts; IPD or Day Case need both IPD accounts |
| Head of department | Employee from HR, or a manual override | DEP-09 | HR designation fills it ("From HR"); a separated head is flagged |
| Clinics | One or more clinics of the company | DEP-10 | Removed links stay under "Previously linked" |
| Four finance accounts | OPD and IPD revenue and expense | DEP-05 to DEP-08 | Side panel "Complete", "Missing mapping" or "Inactive account"; RPT-14 shows them |
| Flags A, B, C and description | Future flags | DEP-13 | Saved and shown in the side panel |
| **Warehouse** Company, branch, code, name, type, category, location, custodian, flags, description | Stock location | WH-01 to WH-04 | Custodian must be an active user; does not grant stock rights |
| **Entity rule** Value, effective from, reason | Branch override of a company or system value | RUL-01 to RUL-05 | Preview before activation; overlapping periods are blocked |
| **HR employee** Reference, name, job title, branch, department, education | Demo stand-in for HR | USR-09, USR-10 | Employee users read the name and education read-only |
| Head of department for | HR designation of the head | DEP-09 | Department Master offers "Use HR value"; one head per department |
| Leaving date, separation, rehire | HR lifecycle | USR-11 to USR-15 | Separation deactivates the user; rehire needs a review |
| **User** Type, HR employee or home branch | Employee or Non Employee | USR-09 | Employee name comes from HR |
| Login, email, mobile, authentication, activation | Sign-in and first activation | USR-02, USR-03 | New user has no access; temporary password or activation link |
| Active from and to | Validity | USR-11, USR-13 | Earliest of Active to, expiry and HR separation ends access |
| Classification, Doctor, Nurse, Technician | Profile only, no permission | USR-16, USR-22 | Shown on the profile and RPT-13 |
| Admitting doctor, Show on mobile app | Doctor flags | USR-23 | Mobile preview appears for an active doctor |
| Languages, services | From Master Data | USR-18 | Inactive services cannot be newly ticked |
| Photo, signature | PNG or JPEG up to 5 MB | USR-17, USR-20 | Version number and audit event |
| Education and details | Non Employee only (Employee reads HR) | USR-19 | Saved on the profile |
| **Role** Copy source, code, name, scope, owning company | New role from an existing one | ROL-01 | Created inactive; activate it after review |
| Module rights | Screen by action matrix | ROL-02, ROL-07, ROL-08 | Ticking any action also ticks View; privileged rights need approval |
| **Access** Company, branch, department, clinic, warehouse | Exact context | MAP-02, MAP-04 | Lists only show the chosen company's records |
| Role, effective from and to, default, reason | What the user can do there and when | MAP-03, MAP-13, USR-06 | One default context; overlapping duplicates rejected |
| Associated users | Default colleagues | MAP-15 | Only active users can be the default |
| **First sign-in** | Temporary password change and Home | LOG, HOM-01, HOM-05 | Only permitted screens; forbidden URLs show Access denied |
| **Delete** on any record | Removes only unused records | ADM-05 | Used records show "Cannot delete" with what uses them and offer Deactivate |
