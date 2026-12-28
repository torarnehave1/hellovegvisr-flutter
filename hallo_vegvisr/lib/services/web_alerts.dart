import 'dart:convert';
import 'dart:js_interop';
import 'package:shared_preferences/shared_preferences.dart';

@JS('halloChatAlerts')
external JSPromise<JSString> _call(JSString action, JSString identity);

Future<String> chatAlerts(String action) async {
  try {
    final prefs = await SharedPreferences.getInstance();
    if (prefs.getBool('logged_in') != true) return 'signedOut';
    final identity = jsonEncode({
      'user_id': prefs.getString('user_id'),
      'phone': prefs.getString('user_phone'),
      'email': prefs.getString('user_email'),
    });
    final result = _call(action.toJS, identity.toJS).toDart;
    return (await result.timeout(
      Duration(seconds: action == 'disable' ? 4 : 60),
    )).toDart;
  } catch (_) {
    return 'error';
  }
}
