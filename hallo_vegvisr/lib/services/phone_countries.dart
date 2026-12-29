/// Countries that can sign in by SMS. Keep in step with
/// sms-worker/phone-numbers.js in vegvisr-frontend, which has the final say.
class PhoneCountry {
  const PhoneCountry(this.name, this.dialCode, this.example, this._mobile);

  final String name;
  final String dialCode;
  final String example;
  final String _mobile;

  /// Full number with country code, or null when it is not a mobile number here.
  /// Also accepts a number pasted with this country's code in front.
  String? toInternational(String input) {
    var number = input.replaceAll(RegExp(r'[\s().-]'), '');
    if (number.startsWith('00')) number = '+${number.substring(2)}';
    if (number.startsWith(dialCode)) number = number.substring(dialCode.length);
    if (dialCode == '+90' && number.startsWith('0')) {
      number = number.substring(1);
    }
    return RegExp('^$_mobile\$').hasMatch(number) ? '$dialCode$number' : null;
  }
}

const phoneCountries = [
  PhoneCountry('Norway', '+47', '12345678', r'\d{8}'),
  PhoneCountry('Spain', '+34', '612345678', r'[67]\d{8}'),
  PhoneCountry('Italy', '+39', '3123456789', r'3\d{8,9}'),
  PhoneCountry('USA', '+1', '2025550123', r'[2-9]\d{2}[2-9]\d{6}'),
  PhoneCountry('Turkey', '+90', '5012345678', r'5\d{9}'),
];
