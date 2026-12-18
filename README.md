# CYT Movement Membership Portal

CYT Movement has a public homepage, separate regular and executive application forms, private administrator and member portals, printable membership cards, and administrator reports. Applications and face photos are saved to Supabase PostgreSQL and a **private** Supabase Storage bucket.

## Set up or update Supabase

1. Open your project's **SQL Editor** in Supabase and run [`supabase-schema.sql`](./supabase-schema.sql). It creates the application table when needed, migrates existing registrations, configures the private photo bucket, and adds administrator-only database access.
2. In **Project Settings → API**, copy the project URL and **public anon/publishable key** into [`supabase-config.js`](./supabase-config.js). Never put a `service_role` or secret key in this website.
3. In the Supabase dashboard under **Authentication → Users**, create or invite the administrator account. Disable public account sign-ups in Supabase Auth settings.
4. In **Authentication → Users**, copy that administrator's user ID. In the Supabase **SQL Editor**, run the following after replacing the example UUID with the administrator's actual user ID:

   ```sql
   insert into public.cyt_admins (user_id)
   values ('REPLACE-WITH-ADMIN-USER-UUID'::uuid)
   on conflict (user_id) do nothing;
   ```

5. Deploy the site over HTTPS. The public homepage is `index.html`; regular applications use `membership.html`, and executive applications use `official.html`. Administrator, member, and official portals are `admin.html`, `member-portal.html`, and `official-portal.html`. For local testing, serve the folder from a local web server; opening an HTML file directly may prevent the browser from reaching Supabase.

## Administrator dashboard and privacy

The public registration page has no member sign-in and displays no application records. Submitters receive only a success/failure message; they cannot read their submission back. The administrator portal has no public sign-up and accepts only Supabase Auth accounts whose user IDs have been explicitly added to `public.cyt_admins`. **Row-level security** in Supabase restricts reading the application sheet and private profile photos to those administrator accounts. Adding another administrator requires access to the Supabase project dashboard and a deliberate SQL change.

Administrators can search/filter applications, open all of an application's saved details, view its private photo, approve or reject pending applications, and suspend or restore approved memberships. Approval generates a five-digit ID for regular members or a seven-digit ID for executive members. Decisions and ID assignment are enforced by database permissions and a trigger, not by hiding controls in the browser. The reporting area generates the complete register, status reports, membership-category counts, monthly registrations, annual memberships, and suspended-member reports. Excel-compatible `.xls` files download directly; PDF reports open the browser print dialog, where administrators can save as PDF. Private photo links expire after 10 minutes. Exports contain personal information and should be stored and shared securely.

The application stores administrator access tokens in memory for the current page only. Sign out when finished. Enable multi-factor authentication for administrator accounts where available, use individual strong passwords, and review the authorized administrator list regularly. Supabase project owners can still access data directly through the Supabase dashboard.

## Member and official portals

There is no public member account creation. After an application is approved, an administrator invites the applicant's matching email under **Supabase Authentication → Users**, copies that Auth user's ID, and links it in the application's **Member portal access** panel in `admin.html`. A database trigger verifies that the application is approved and the Auth email matches; it assigns either the member or official role from the application type. The user can then sign in at `member-portal.html` or `official-portal.html`. Database row-level security restricts each account to its own approved record, and suspended memberships cannot sign in to a portal. Administrators continue to use only `admin.html`.

Passwords are managed by Supabase Auth and are never readable by this application. Portal users can request a password-reset email or change their password after signing in. The Supabase project's allowed redirect URLs must include both portal pages for password recovery links to return successfully. Approved members can print a membership card from their portal; the card is hidden until an ID has been assigned.

The database limits anonymous visitors to inserting an application and the private Storage bucket limits them to uploading a WebP profile photo of up to 5 MB. The registration forms do not write submissions to local or session storage; they POST directly to Supabase over HTTPS, clear the form after a successful save, and clear unsent form data when the page is left. Browser autofill is disabled on the public forms. Executive-only demographic fields and emergency contacts are accepted only from executive applications; administrators alone can read them. A database trigger prevents another active (pending or approved) application with the same email address, ignoring letter case; a rejected applicant may apply again. Anonymous visitors and signed-in non-administrators cannot read applications or download photos. Uploaded photos may remain in Storage if a network failure occurs after an upload but before the matching application is saved; an administrator should review and remove any orphaned files in the Supabase dashboard.

While an authorized administrator is signed in and the dashboard page is open, it checks for new application IDs every 15 seconds, including while the tab is in the background. When a new record is found, the dashboard refreshes the register and displays an in-page alert and session count; applicant details are fetched only after that check and remain behind administrator row-level security. Administrators may enable browser desktop alerts from the dashboard; those alerts contain only a count, never applicant details. Browser permission is required, background checks may be delayed by browser power-saving, and no alert is sent while the dashboard is closed or signed out.

## Application fields

- Name, email, phone, and one of Liberia's 15 counties
- Town, community, or address, plus highest level of education
- Membership type: Student member, Volunteer member, Working professional, or Supporter or partner
- The executive form collects date of birth, gender, nationality, WhatsApp number, district, city/community, school or institution, executive position, and optional emergency contact details
- One or more participation interests: Youth; School and work; Education and literacy; Empowerment; Mentorship; Skills training; Community outreach; Events and fundraising; Media and advocacy
- A required clear face photo (at least 240 × 240 pixels), previewed before submission and re-encoded as WebP
- Optional emergency contact name and phone number on the executive form only
- Optional occupation or area of study and a note about why they want to join
- Required consent to use the submitted information and photo to process the application

Applications receive a server-generated timestamp and `pending` status. Regular members apply at [`membership.html`](./membership.html); executive applicants use the separate pink-and-white [`official.html`](./official.html) form, which includes the additional demographic and location details listed above. Emergency contacts are collected only on the executive form. Both forms remain applications until an authorized administrator approves them. The system does not send email notifications or collect payments.

Member IDs are allocated only when an administrator approves an application. Rejected and pending applications do not receive an ID. The regular and executive ID ranges are separate and unique; the five-digit regular range has a maximum capacity of 90,000 IDs and will need an explicit policy before it is exhausted.

## Existing installations and privacy

The SQL script preserves existing registration records. On an existing table, the previous membership-type constraint is replaced with `NOT VALID` constraints that retain legacy applications for administrator review; the insert policy restricts new regular applications to the four current choices and executive applications to the separate executive form. Pending applications can be decided once; approved records are not editable through the portal. New registrations must include the newly required application fields and a private photo path.

Profile photos are stored in a private bucket, not in a public URL. The public form intentionally cannot retrieve uploaded files. Uploaded photos may remain in Storage if a network failure occurs after an upload but before the matching application is saved; a staff member should review and remove any orphaned files in the Supabase dashboard.

Before sharing the site publicly, run the updated SQL schema, configure authorized staff access, add suitable spam protections and any privacy/retention details your organization requires, and explain to applicants how CYT Movement will use and retain their personal information and face photo. The application URLs are not secret; database row-level security is what prevents applicants and non-administrators from reading membership records.
