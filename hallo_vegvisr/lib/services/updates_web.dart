import 'dart:js_interop';

@JS('halloUpdates')
external void _updates(JSNumber release, JSBoolean manual);

void checkForUpdates({bool manual = false}) {
  const release = int.fromEnvironment('HALLO_WEB_RELEASE');
  if (release > 0) {
    try {
      _updates(release.toJS, manual.toJS);
    } catch (_) {
      // An older cached web shell must not prevent startup.
    }
  }
}
