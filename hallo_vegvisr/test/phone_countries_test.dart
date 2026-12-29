import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hallo_vegvisr/screens/login_screen.dart';
import 'package:hallo_vegvisr/services/phone_countries.dart';
import 'package:package_info_plus/package_info_plus.dart';

void main() {
  test('numbers get the chosen country code', () {
    String? full(String code, String input) => phoneCountries
        .firstWhere((c) => c.dialCode == code)
        .toInternational(input);
    expect(full('+47', '900 00 001'), '+4790000001');
    expect(full('+47', '+47 90000001'), '+4790000001');
    expect(full('+47', '47000001'), '+4747000001');
    expect(full('+34', '0034 600 000 001'), '+34600000001');
    expect(full('+39', '3200000001'), '+393200000001');
    expect(full('+1', '(202) 555-0123'), '+12025550123');
    expect(full('+90', '0532 000 00 01'), '+905320000001');
    expect(full('+47', '123'), isNull);
    expect(full('+34', '90000001'), isNull);
    expect(full('+34', '+4790000001'), isNull);
  });

  testWidgets('choosing Spain changes the prefix', (tester) async {
    PackageInfo.setMockInitialValues(
      appName: 'Hallo',
      packageName: 'hallo',
      version: '1.0.0',
      buildNumber: '1',
      buildSignature: '',
    );
    await tester.pumpWidget(const MaterialApp(home: LoginScreen()));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Norway (+47)'));
    await tester.tap(find.text('Norway (+47)'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Spain (+34)').last);
    await tester.pumpAndSettle();
    final field = tester.widget<TextField>(find.byType(TextField));
    expect(field.decoration!.prefixText, '+34 ');
  });
}
