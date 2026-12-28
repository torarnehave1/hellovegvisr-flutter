import 'dart:js_interop';
import 'dart:typed_data';
import 'package:cross_file/cross_file.dart';
import 'package:http/http.dart' as http;
import 'package:record/record.dart';
import 'package:video_player/video_player.dart';
import 'package:web/web.dart' as web;

Future<void> startRecording(AudioRecorder recorder, String prefix) async {
  // record_web ignores the output path and returns a blob URL from stop().
  final encoder = await recorder.isEncoderSupported(AudioEncoder.aacLc)
      ? AudioEncoder.aacLc
      : await recorder.isEncoderSupported(AudioEncoder.opus)
      ? AudioEncoder.opus
      : AudioEncoder.wav;
  await recorder.start(
    RecordConfig(encoder: encoder, bitRate: 128000, sampleRate: 44100),
    path: prefix,
  );
}

Future<XFile> recordingFile(String path) async {
  // Reuse the recorder's object URL. Its random ID has no extension.
  final response = await web.window.fetch(path.toJS).toDart;
  if (!response.ok) throw Exception('Unable to read recording');
  final format = _audioFormat(response.headers.get('content-type'));
  final stem = 'voice_${DateTime.now().millisecondsSinceEpoch}';
  return XFile(path, name: '$stem.${format.ext}', mimeType: format.mime);
}

Future<XFile> voiceForSharing(String audioUrl, String name) async {
  final response = await http.get(Uri.parse(audioUrl));
  if (response.statusCode != 200) throw Exception('Unable to read voice note');
  final format = _audioFormat(response.headers['content-type']);
  final stem = name.replaceFirst(RegExp(r'\.m4a$'), '');
  return XFile.fromData(
    response.bodyBytes,
    name: '$stem.${format.ext}',
    mimeType: format.mime,
  );
}

({String ext, String mime}) _audioFormat(String? header) {
  final type = header?.split(';').first.trim().toLowerCase();
  final ext = switch (type) {
    'audio/webm' => 'webm',
    'audio/wav' || 'audio/x-wav' || 'audio/wave' => 'wav',
    'audio/ogg' => 'ogg',
    'audio/opus' => 'opus',
    'audio/aac' => 'aac',
    _ => 'm4a',
  };
  return (ext: ext, mime: ext == 'm4a' ? 'audio/mp4' : type!);
}

void releaseRecording(String? path) {
  if (path != null && path.startsWith('blob:')) web.URL.revokeObjectURL(path);
}

VideoPlayerController localVideo(String path) =>
    VideoPlayerController.networkUrl(Uri.parse(path));

Future<Uint8List?> videoPoster(String path) async {
  final video = web.HTMLVideoElement()..muted = true;
  try {
    final ready = video.onLoadedData.first;
    video.src = path;
    video.load();
    await ready.timeout(const Duration(seconds: 3));
    final canvas = web.HTMLCanvasElement()
      ..width = 512
      ..height = (512 * video.videoHeight / video.videoWidth).round();
    (canvas.getContext('2d') as web.CanvasRenderingContext2D).drawImage(
      video,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    return Uri.parse(canvas.toDataURL('image/jpeg')).data!.contentAsBytes();
  } finally {
    video.removeAttribute('src');
    video.load();
  }
}
