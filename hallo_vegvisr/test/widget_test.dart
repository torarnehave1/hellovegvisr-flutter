import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hallo_vegvisr/main.dart';
import 'package:hallo_vegvisr/services/auth_service.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  testWidgets('signed-out users see SMS login and invalid input stays local', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    PackageInfo.setMockInitialValues(
      appName: 'Hallo Vegvisr',
      packageName: 'hallo_vegvisr',
      version: '1.0.14',
      buildNumber: '8',
      buildSignature: '',
    );
    await tester.pumpWidget(const MyApp());
    await tester.pumpAndSettle();
    expect(find.text('Sign in with SMS'), findsOneWidget);
    await tester.enterText(find.byType(TextField), '123');
    await tester.ensureVisible(find.text('Send SMS Code'));
    await tester.tap(find.text('Send SMS Code'));
    await tester.pumpAndSettle();
    expect(
      find.textContaining('Please enter a valid phone number'),
      findsOneWidget,
    );
  });

  test('logout clears the saved identity as well as the login flag', () async {
    SharedPreferences.setMockInitialValues({
      'logged_in': true,
      'user_id': 'test-id',
      'user_phone': '+4700000000',
      'user_email': 'tester@example.org',
    });
    final auth = AuthService();
    await auth.logout();
    expect(await auth.isLoggedIn(), isFalse);
    expect(await auth.getUserId(), isNull);
    expect(await auth.getPhone(), isNull);
    expect(await auth.getEmail(), isNull);
  });
}
