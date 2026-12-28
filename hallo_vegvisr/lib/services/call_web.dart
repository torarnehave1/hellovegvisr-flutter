import 'dart:js_interop';

@JS('halloCalls')
external JSPromise<JSBoolean> _bridge(JSString action, JSString id);

Future<bool> halloCalls(String action, String id) async {
  if (Uri.base.host != 'hallo.vegr.ai') return false;
  try {
    return (await _bridge(action.toJS, id.toJS).toDart).toDart;
  } catch (_) {
    return false;
  }
}
