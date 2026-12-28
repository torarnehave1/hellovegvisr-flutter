@TestOn('browser')
library;

import 'dart:typed_data';
import 'package:cross_file/cross_file.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hallo_vegvisr/media/media_web.dart';

void main() {
  for (final format in {
    'audio/mp4;codecs=mp4a.40.2': 'm4a',
    'audio/webm;codecs=opus': 'webm',
    'audio/wav': 'wav',
  }.entries) {
    test(
      'recorder blob retains bytes and format for ${format.value}',
      () async {
        final bytes = Uint8List.fromList([0, 7, 32, 255]);
        final source = XFile.fromData(bytes, mimeType: format.key);
        try {
          final file = await recordingFile(source.path);
          expect(file.path, source.path);
          expect(file.name, endsWith('.${format.value}'));
          expect(file.mimeType, format.key.split(';').first);
          expect(await file.readAsBytes(), bytes);
        } finally {
          releaseRecording(source.path);
        }
      },
    );
  }
}
