import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../services/call_stub.dart'
    if (dart.library.js_interop) '../services/call_web.dart';

class CallContacts extends StatefulWidget {
  const CallContacts({super.key, this.drawer = false});
  final bool drawer;
  @override
  State<CallContacts> createState() => _CallContactsState();
}

class _CallContactsState extends State<CallContacts> {
  late final eligibility = check();
  Future<bool> check() async {
    final prefs = await SharedPreferences.getInstance();
    final id = prefs.getString('user_id');
    if (id == null || prefs.getBool('logged_in') != true) return false;
    return halloCalls('check', id);
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<bool>(
    future: eligibility,
    builder: (context, snapshot) {
      if (snapshot.data != true) return const SizedBox.shrink();
      void open() {
        if (widget.drawer) Navigator.pop(context);
        halloCalls('open', '');
      }

      const icon = Icon(Icons.contacts_outlined);
      return widget.drawer
          ? ListTile(leading: icon, title: const Text('Contacts'), onTap: open)
          : IconButton(icon: icon, tooltip: 'Contacts', onPressed: open);
    },
  );
}
