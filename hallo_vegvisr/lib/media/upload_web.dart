import 'dart:async';
import 'dart:js_interop';
import 'package:web/web.dart' as web;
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
  // ImagePicker returns a local blob URL. Send its Blob directly so a video
  // never has to be copied into the Dart heap. XHR exposes upload progress.
  final request = web.XMLHttpRequest();
  final result = Completer<({int statusCode, String body})>();
  final fetch = web.AbortController();
  request.open('POST', uri.toString());
  request.timeout = const Duration(minutes: 15).inMilliseconds;
  request.setRequestHeader('Content-Type', contentType);
  request.setRequestHeader(
    'X-File-Name',
    fileName.replaceAll(RegExp(r'[^ -~]'), '_'),
  );
  request.upload.onprogress = ((web.ProgressEvent event) {
    onProgress?.call(event.loaded.toInt(), length);
  }).toJS;
  request.onload = ((web.Event _) {
    result.complete((statusCode: request.status, body: request.responseText));
  }).toJS;
  request.onerror = ((web.Event _) {
    result.completeError(
      Exception('Media upload failed. Check network and CORS.'),
    );
  }).toJS;
  request.ontimeout = ((web.Event _) {
    result.completeError(TimeoutException('Media upload timed out'));
  }).toJS;
  request.onabort = ((web.Event _) {
    result.completeError(Exception('Upload cancelled'));
  }).toJS;
  onCancel?.call(() {
    fetch.abort();
    request.abort();
  });
  final response = await web.window
      .fetch(file.path.toJS, web.RequestInit(signal: fetch.signal))
      .toDart;
  if (!response.ok) throw Exception('Cannot read selected media');
  final blob = await response.blob().toDart;
  if (fetch.signal.aborted) throw Exception('Upload cancelled');
  request.send(blob);
  return result.future;
}
