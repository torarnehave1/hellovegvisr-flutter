import 'dart:io';
import 'dart:typed_data';
import 'package:cross_file/cross_file.dart';
import 'package:http/http.dart' as http;
import 'package:path_provider/path_provider.dart';
import 'package:record/record.dart';
import 'package:video_player/video_player.dart';
import 'package:video_thumbnail/video_thumbnail.dart';

Future<void> startRecording(AudioRecorder recorder, String prefix) async {
  final dir = await getTemporaryDirectory();
  await recorder.start(
    const RecordConfig(
      encoder: AudioEncoder.aacLc,
      bitRate: 128000,
      sampleRate: 44100,
    ),
    path: '${dir.path}/${prefix}_${DateTime.now().millisecondsSinceEpoch}.m4a',
  );
}

Future<XFile> recordingFile(String path) async =>
    XFile(path, mimeType: 'audio/mp4');
void releaseRecording(String? path) {}

VideoPlayerController localVideo(String path) =>
    VideoPlayerController.file(File(path));

Future<Uint8List?> videoPoster(String path) => VideoThumbnail.thumbnailData(
  video: path,
  imageFormat: ImageFormat.JPEG,
  maxWidth: 512,
  quality: 75,
);

Future<XFile> voiceForSharing(String audioUrl, String name) async {
  final dir = await getApplicationDocumentsDirectory();
  final safeName = name.replaceAll(RegExp(r'[^a-zA-Z0-9._-]'), '_');
  final file = File('${dir.path}/$safeName');
  if (!await file.exists()) {
    final response = await http.get(Uri.parse(audioUrl));
    if (response.statusCode != 200) {
      throw Exception('Failed to download audio (${response.statusCode})');
    }
    await file.writeAsBytes(response.bodyBytes);
  }
  return XFile(file.path);
}
