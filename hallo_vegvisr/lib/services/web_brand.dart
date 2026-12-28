import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart' show Color;

final _host = kIsWeb ? Uri.base.host : '';
final isSoDesign = _host == 'hallo.sodesign.no';
final hasWebBrand = isSoDesign || _host == 'hallo.nibi.no';
final webBrandTitle = isSoDesign ? 'Hallo S.O. Design' : 'Hallo NIBI';
final webBrandLogo = isSoDesign ? 'assets/sodesign.png' : 'assets/nibi.png';
const soAccent = Color(0xFFA3386B);
