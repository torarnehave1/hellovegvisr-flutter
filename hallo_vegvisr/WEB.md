# Hallo Vegvisr in the browser

The webassembly branch builds the existing Flutter app from lib/main.dart.
Android and iOS keep their native media implementations. The browser client
uses the same VEGR.AI services and needs an Internet connection.

## Build and test

Run these commands from hallo_vegvisr with Flutter 3.50.4 and Chrome installed.

```sh
flutter pub get --enforce-lockfile
flutter test --no-pub test/widget_test.dart
flutter test --no-pub --platform chrome --wasm test/media_web_test.dart
flutter build web --no-pub --wasm --no-web-resources-cdn
python3 -m http.server 8080 --bind 127.0.0.1 --directory build/web
```

Open http://127.0.0.1:8080/ on the development computer. Flutter chooses
main.dart.wasm where supported and main.dart.js otherwise. The renderer
files are bundled with the app. Serve the whole directory over HTTP or HTTPS.
Opening index.html as a local file will fail.

## Cloudflare Pages

Deploy the contents of build/web at the root of a dedicated HTTPS origin.
For Direct Upload, put index.html at the top level of the ZIP alongside
_headers, assets, canvaskit, the bootstrap scripts, and the compiled app.
Keep the generated filenames together on every update. The included _headers
sets the Wasm and module media types and requests cache revalidation.
Single-threaded rendering lets the app load cross-origin media without
requiring cross-origin isolation. The web manifest supports standalone launch
from the home screen. It does not provide offline access.

## Before inviting testers

- Verify SMS delivery and sign-in with a test account on the chosen origin.
  Try a reload and logout. The native reviewer shortcut is excluded on web.
- Check access to private graphs and chats on the server. Browser storage
  holds the client's login state and is editable by the visitor. The Workers
  must verify identity and resource access independently for each request.
- On iPhone Safari and Android Chrome, check home-screen launch, branding,
  graph editing, microphone permission, playback, media uploads and sharing.
  Confirm the Workers allow the production origin and upload headers.
- Browser push notifications and Firebase Gemini are disabled until a
  Firebase web app is configured. The SMS login does not depend on Firebase.
