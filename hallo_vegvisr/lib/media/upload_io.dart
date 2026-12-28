import 'dart:convert';
import 'dart:io';
import 'package:cross_file/cross_file.dart';

Future<({int statusCode, String body})> postMedia(
  Uri uri,
  XFile file,
  int length,
  String fileName,
  String contentType,
  void Function(int, int)? onProgress,
  void Function(void Function())? onCancel,
) async {
  final client = HttpClient()..connectionTimeout = const Duration(seconds: 15);
  try {
    final request = await client
        .postUrl(uri)
        .timeout(const Duration(seconds: 15));
    request.headers.set(HttpHeaders.contentTypeHeader, contentType);
    request.headers.set('X-File-Name', fileName);
    request.contentLength = length;

    onCancel?.call(() {
      try {
        request.abort();
      } catch (_) {
        // ignore
      }
      client.close(force: true);
    });

    // Stream (no full buffering) + progress.
    var sent = 0;
    var sinceFlush = 0;
    const flushEveryBytes = 1024 * 1024; // 1MB
    await for (final chunk in file.openRead().timeout(
      const Duration(minutes: 10),
    )) {
      request.add(chunk);
      sent += chunk.length;
      sinceFlush += chunk.length;
      if (sinceFlush >= flushEveryBytes) {
        sinceFlush = 0;
        await request.flush();
      }
      onProgress?.call(sent, length);
    }
    onProgress?.call(length, length);
    final response = await request.close().timeout(const Duration(minutes: 15));

    final body = await utf8.decoder
        .bind(response)
        .join()
        .timeout(const Duration(minutes: 2));

    return (statusCode: response.statusCode, body: body);
  } finally {
    client.close(force: true);
  }
}
