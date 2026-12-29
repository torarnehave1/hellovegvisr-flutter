# Hallo private contacts

Use Node 24, npm install and npm test. The build replaces the first line of v4.mjs (test placeholders) with browser assets. Tests simulate the SMS gateway, Web Push and RealtimeKit without sending messages or making calls. The Worker is scoped to hallo.vegr.ai/call/*.

## Deployment

Upload worker.js and webpush.js as modules and sdk.txt as text. Preserve PilotLine (SQLite-backed Durable Object), its original namespace and object name, rate limits LIMIT and SEND, and the existing TEST, ACCOUNTS and VAPID secrets. Never put credentials in source control.

- TEST holds the two founding phones and their original meeting tokens. The old pilot deadline is superseded by 30-day verified browser sessions.
- ACCOUNTS holds their two corresponding user IDs in the original order. Keep this mapping immutable to preserve history.
- MANAGERS is a JSON array of approved founding slot numbers. Only these slots can add or deactivate users. Without this binding no user has management rights.
- REALTIME is an optional Cloudflare Realtime API credential. Without it, new contacts can chat while only the original pair can call.
- VAPID holds subject, publicKey and privateKey for the dedicated /call/push/ registration.

## Access and storage

Contacts → Manage users adds Norwegian mobile numbers and names to this private pilot only. Share the app link manually. The app checks eligibility for showing Contacts. Each phone must verify with the SMS gateway to obtain a secure HttpOnly session. Adding users does not send an SMS. A new verification replaces the last browser session for that account.

New testers are linked only to their inviting administrator. Both founding phones can add a new user directly from Add contact or link an already approved person by phone. The roster stays private to administrators. Ordinary users cannot add contacts unless SELF_SERVICE_CONTACTS is explicitly set to the string true. Even then, they can only link existing approved people and cannot grant access or manage users. The server checks the active session and the contact relationship for private chat and calling. Deactivating a user ends their pilot session and removes their call-alert subscription. It preserves prior messages and does not affect the separate group-chat service.

PilotLine stores a small pilot roster with stable append-only slots, messages keyed by ordered account pairs, and one busy line per participant. The original pair retains its chat keys and meeting. Newly linked pairs get distinct RealtimeKit meetings on first answer. Participant tokens are minted per call with a 15-minute join window. The same pair can reuse its meeting. Voice calls start with video off. Recording requires consent and is available for video only.

The administrator manages access, not other users' transcripts. Messages are stored on the server and are not end-to-end encrypted. This pilot uses one Durable Object for all pairs and is intended for small groups.

## Android contact picker

Choose from phone contacts requests a single selection with only name and telephone fields. The embedded form synchronously invokes the top-level page during the tap. Unsupported browsers keep the manual form. Numbers are restricted to the existing Norwegian pilot. Selection does not register a tester until the administrator submits the form.

Run `python test_picker.py` with Python Playwright and Chromium installed. This simulates the picker and checks manual entry without sending data outside the test. On Android Chrome also test tapping the picker, cancelling, selecting a contact and confirming the number before saving.
