# Private call pilot

Use Node 24, npm install and npm test. Tests simulate SMS, call states and encrypted Web Push without external recipients. The build replaces the first line of v4.mjs (test placeholders) with the browser assets.

The hallo-call-pilot Worker serves hallo.vegr.ai/call/* only. Upload worker.js and webpush.js as modules and sdk.txt as text. Preserve the PilotLine SQLite Durable Object binding LINE, rate limits LIMIT and SEND and secret bindings on every update.

TEST holds phones, tokens and until (UTC). ACCOUNTS holds the two matching user IDs in the same order (Android, iPhone). VAPID holds subject, publicKey and privateKey for the dedicated /call/push/ registration. Keep secrets outside source control. The eligibility check controls discoverability only. Calling requires a separately verified, expiring HttpOnly session. A new verification replaces the previous browser for that slot.

## Private chat

The two verified accounts share one conversation. The server derives the sender from the session and stores text and call records in PilotLine storage under the ordered account pair. A client-generated nonce makes message retries idempotent. The initial history contains 30 entries with earlier pages available. Call durations run from answer to end or last confirmed activity. The pilot expiry blocks access and does not erase the stored history.

## Voice and video

The verified pair reuses one private RealtimeKit meeting. Each dial creates a separate Hallo call ID and each finished call creates one history entry. The participant token is sent only once the call has been answered. The pilot does not create or consume a pool of rooms. Voice calls initialize with video disabled. Consent-based recording remains available on video calls.

This deployment supports one fixed pair only. Additional pairs require separate meeting credentials, participant authorization, signaling and session routing. Never reuse this meeting for another pair or commit tokens to source.
