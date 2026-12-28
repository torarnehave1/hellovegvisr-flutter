# Private call pilot

Use Node 24, npm install and npm test. Tests simulate SMS, call states and encrypted Web Push without external recipients. The build replaces the first line of v4.mjs (test placeholders) with the browser assets.

The hallo-call-pilot Worker serves hallo.vegr.ai/call/* only. Upload worker.js and webpush.js as modules and sdk.txt as text. Preserve the PilotLine SQLite Durable Object binding LINE, rate limits LIMIT and SEND and secret bindings on every update.

TEST holds phones, tokens and until (UTC). ACCOUNTS holds the two matching user IDs in the same order (Android, iPhone). VAPID holds subject, publicKey and privateKey for the dedicated /call/push/ registration. Keep secrets outside source control. The eligibility check controls discoverability only. Calling requires a separately verified, expiring HttpOnly session. A new verification replaces the previous browser for that slot.

## Private chat

The two verified accounts share one conversation. The server derives the sender from the session and stores text and call records in PilotLine storage under the ordered account pair. A client-generated nonce makes message retries idempotent. The initial history contains 30 entries with earlier pages available. Call durations run from answer to end or last confirmed activity. The pilot expiry blocks access and does not erase the stored history.

## Video rooms

The optional ROOMS secret is an array of objects with a unique meeting id and two tokens ordered like ACCOUNTS. The server reserves one room upon answer and remembers consumed IDs. Keep previously allocated rooms in the secret until outstanding calls finish. Exhaustion returns 409 while chat remains available. Without ROOMS the original two-device pilot room remains in use. Never include real participant tokens in source or test data.

Do not expand the pair without implementing account-specific sessions, per-conversation authorization and recipient-specific signaling.
