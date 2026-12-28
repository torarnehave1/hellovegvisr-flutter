import 'package:flutter/material.dart';
import '../services/web_alerts_stub.dart'
    if (dart.library.js_interop) '../services/web_alerts.dart';

class ChatAlertSettings extends StatefulWidget {
  const ChatAlertSettings({super.key});

  @override
  State<ChatAlertSettings> createState() => _ChatAlertSettingsState();
}

class _ChatAlertSettingsState extends State<ChatAlertSettings> {
  bool busy = false;
  String status = 'off';

  @override
  void initState() {
    super.initState();
    run('status');
  }

  Future<void> run(String action) async {
    setState(() => busy = true);
    final result = await chatAlerts(action);
    if (!mounted) return;
    setState(() {
      busy = false;
      if (action != 'test') status = result;
    });
    if (action == 'test') {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            result == 'tested'
                ? 'Local test requested on this device.'
                : 'Could not show a notification. Check your device settings.',
          ),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final hint = switch (status) {
      'install' =>
        'On iPhone, open Safari, tap Share, then Add to Home Screen. Open Hallo Vegvisr from its icon to enable alerts.',
      'unsupported' => 'This browser does not support push notifications.',
      'denied' =>
        'Allow notifications for Hallo Vegvisr in your device or browser settings first.',
      'signedOut' => 'Please sign in again to enable notifications.',
      'error' =>
        'Could not enable alerts. Check your connection and try again.',
      _ => 'Receive new group message alerts on this device.',
    };
    final locked =
        busy ||
        const {
          'install',
          'unsupported',
          'denied',
          'signedOut',
        }.contains(status);
    return Column(
      children: [
        SwitchListTile(
          title: const Text('Group message alerts'),
          secondary: const Icon(
            Icons.notifications_outlined,
            color: Color(0xff4f6d7a),
          ),
          subtitle: Text(hint),
          value: status == 'on',
          onChanged: locked
              ? null
              : (enabled) => run(enabled ? 'enable' : 'disable'),
        ),
        if (busy) const LinearProgressIndicator(),
        if (status == 'on')
          TextButton.icon(
            icon: const Icon(Icons.notifications_active_outlined),
            label: const Text('Test notification'),
            onPressed: busy ? null : () => run('test'),
          ),
      ],
    );
  }
}
