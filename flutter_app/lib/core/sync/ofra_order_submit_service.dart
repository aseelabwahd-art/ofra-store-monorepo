import 'dart:convert';
import 'dart:typed_data';
import 'dart:math';

import '../network/dio_client.dart';

/// Uploads receipt images only. OrderRepository owns order submission.
class OfraOrderSubmitService {
  final String supabaseUrl;
  final String anonKey;
  static const bucket = 'payment-receipts';
  static const maxBytes = 5 * 1024 * 1024;
  static const invalidImage = 'اختر ملف صورة صالحاً لا يتجاوز 5 ميغابايت.';
  static const _mimeByExtension = {
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'png': 'image/png',
    'webp': 'image/webp',
    'gif': 'image/gif',
    'bmp': 'image/bmp',
    'avif': 'image/avif',
    'heic': 'image/heic',
    'heif': 'image/heif',
    'tif': 'image/tiff',
    'tiff': 'image/tiff',
    'ico': 'image/vnd.microsoft.icon',
  };
  static const _extensionByMime = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/bmp': 'bmp',
    'image/x-ms-bmp': 'bmp',
    'image/avif': 'avif',
    'image/heic': 'heic',
    'image/heif': 'heif',
    'image/tiff': 'tiff',
    'image/vnd.microsoft.icon': 'ico',
    'image/x-icon': 'ico',
  };

  static String? receiptMime(Uint8List bytes, String extension) {
    if (bytes.isEmpty || bytes.length > maxBytes) return null;
    bool matches(List<int> signature, [int offset = 0]) {
      if (bytes.length < offset + signature.length) return false;
      for (var i = 0; i < signature.length; i++) {
        if (bytes[offset + i] != signature[i]) return false;
      }
      return true;
    }

    bool hasIsoBmffBrand(Set<String> brands) {
      if (bytes.length < 16 || !matches(ascii.encode('ftyp'), 4)) return false;
      final fileBrands = <String>[
        ascii.decode(bytes.sublist(8, 12), allowInvalid: true),
        for (
          var offset = 16;
          offset + 4 <= bytes.length && offset < 64;
          offset += 4
        )
          ascii.decode(bytes.sublist(offset, offset + 4), allowInvalid: true),
      ];
      return fileBrands.any(brands.contains);
    }

    return switch (extension.toLowerCase().replaceFirst(RegExp(r'^\.'), '')) {
      'jpg' || 'jpeg' when matches([255, 216, 255]) => 'image/jpeg',
      'png' when matches([137, 80, 78, 71, 13, 10, 26, 10]) => 'image/png',
      'webp'
          when matches(ascii.encode('RIFF')) &&
              matches(ascii.encode('WEBP'), 8) =>
        'image/webp',
      'gif'
          when matches(ascii.encode('GIF87a')) ||
              matches(ascii.encode('GIF89a')) =>
        'image/gif',
      'bmp' when matches(ascii.encode('BM')) => 'image/bmp',
      'tif' || 'tiff'
          when matches([0x49, 0x49, 0x2a, 0x00]) ||
              matches([0x4d, 0x4d, 0x00, 0x2a]) ||
              matches([0x49, 0x49, 0x2b, 0x00]) ||
              matches([0x4d, 0x4d, 0x00, 0x2b]) =>
        'image/tiff',
      'avif' when hasIsoBmffBrand({'avif', 'avis'}) => 'image/avif',
      'heic'
          when hasIsoBmffBrand({
            'heic',
            'heix',
            'hevc',
            'hevx',
            'heis',
            'hevm',
            'heim',
            'hevs',
          }) =>
        'image/heic',
      'heif' when hasIsoBmffBrand({'mif1', 'msf1'}) => 'image/heif',
      'ico' when matches([0x00, 0x00, 0x01, 0x00]) =>
        'image/vnd.microsoft.icon',
      _ => null,
    };
  }

  static String? receiptExtension(
    Uint8List bytes, {
    required String fileName,
    String? mimeType,
  }) {
    final extension = fileName.contains('.')
        ? fileName.split('.').last.toLowerCase()
        : '';
    if (receiptMime(bytes, extension) != null) return extension;
    final fallback =
        _extensionByMime[mimeType?.split(';').first.trim().toLowerCase()];
    return fallback != null && receiptMime(bytes, fallback) != null
        ? fallback
        : null;
  }

  bool isReceiptReference(String? value) {
    final prefix =
        '$_baseUrl/storage/v1/object/authenticated/$bucket/receipts/';
    return value != null &&
        value.startsWith(prefix) &&
        RegExp(
          r'^[A-Za-z0-9_-]{24}[.](jpe?g|png|webp|gif|bmp|avif|heic|heif|tiff?|ico)$',
        ).hasMatch(value.substring(prefix.length));
  }

  OfraOrderSubmitService({required this.supabaseUrl, required this.anonKey});

  String get _baseUrl => supabaseUrl.replaceAll(RegExp(r'/+$'), '');

  Future<String?> uploadReceiptBytes({
    required Uint8List bytes,
    required String fileExtension,
    String mimeType = 'image/jpeg',
  }) async {
    final cleanExt = fileExtension.toLowerCase();
    if (_mimeByExtension[cleanExt] != mimeType ||
        receiptMime(bytes, cleanExt) != mimeType) {
      throw const FormatException(invalidImage);
    }
    final random = Random.secure();
    final id = base64UrlEncode(List.generate(18, (_) => random.nextInt(256)));
    final path = 'receipts/$id.$cleanExt';
    final uri = Uri.parse('$_baseUrl/storage/v1/object/$bucket/$path');

    final res = await DioClient.send(
      uri,
      headers: {
        'apikey': anonKey,
        if (!anonKey.startsWith('sb_publishable_'))
          'Authorization': 'Bearer $anonKey',
        'Content-Type': mimeType,
      },
      body: bytes,
    );

    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw Exception('تعذّر رفع الإيصال. تحقق من الصورة وحاول مرة أخرى.');
    }

    return '$_baseUrl/storage/v1/object/authenticated/$bucket/$path';
  }
}
