# Surgery team board setup

1. In your Firebase project enable email/password Authentication and create a Firestore database. Add your GitHub Pages domain to the Authentication authorized domains.
2. Register a Firebase Web app. Copy only its Firebase Web configuration into firebase-config.js. Never add Admin SDK credentials or service account keys.
3. Review firestore.rules. If the project has other apps, merge these rules into the project rules while preserving their protections. This file grants access only under wards and assumes no broader wildcard permits that path.
4. Create your first email/password account and verify the email. In the Firestore console, create the ward document wards/surgery with a name field. Under it, create members/YOUR_VERIFIED_LOWERCASE_EMAIL with field role set to the string pg. This initial PG is added by an administrator.
5. Sign in at team.html and add each invited email under Ward access. The product adds the address to the allowlist. The member opens the team page, creates their account, and verifies their email. Only a PG can add members (PGs or interns) and remove them. Interns do not see the invite form.
6. Sign-in stays on the phone until the member taps Sign out or uses Clear this device on the home page. Use a personal phone, not a shared one, for the team board.
7. Test with fictional UHIDs on two devices. Confirm an uninvited account cannot read the ward, an invited intern sees shared updates but cannot verify or revoke access, and a removed account loses access. The current pilot does not import local browser entries into Firestore.
