import '../services/web_brand.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

class VegvisrLogo extends StatelessWidget {
  const VegvisrLogo({super.key, required this.size});

  final double size;

  @override
  Widget build(BuildContext context) {
    // WebKit can skip the embedded bitmap when flutter_svg draws Black.svg.
    // This PNG is the original image extracted from that file.
    if (kIsWeb) {
      return Image.asset(
        hasWebBrand ? webBrandLogo : 'assets/vegvisr-mark.png',
        width: size,
        height: size,
        semanticLabel: hasWebBrand ? '$webBrandTitle logo' : 'Vegvisr logo',
      );
    }
    return SvgPicture.asset(
      'assets/Black.svg',
      width: size,
      semanticsLabel: 'Vegvisr logo',
    );
  }
}
