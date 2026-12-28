# Private call pilot

Use Node 24, npm install and npm test. Tests simulate SMS, call states and encrypted Web Push without external recipients. The build replaces the first line of v4.mjs (test placeholders) with the browser assets.

The hallo-call-pilot Worker serves hallo.vegr.ai/call/* only. Upload worker.js and webpush.js as modules and sdk.txt as text. Preserve the PilotLine SQLite Durable Object binding LINE, rate limits LIMIT and SEND and secret bindings on every update.

TEST holds phones, tokens and until (UTC). ACCOUNTS holds the two matching user IDs in the same order (Android, iPhone). VAPID holds subject, publicKey and privateKey for the dedicated /call/push/ registration. Keep secrets outside source control. The eligibility check controls discoverability only. Calling requires a separately verified, expiring HttpOnly session. A new verification replaces the previous browser for that slot.

This is a single two-person room. Do not expand the list without implementing per-contact authorization, room isolation and recipient-specific signaling.
