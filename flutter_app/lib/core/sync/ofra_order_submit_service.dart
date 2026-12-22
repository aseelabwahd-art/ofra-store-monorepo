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
  static const invalidImage =
      'اختر صورة JPEG أو PNG أو WebP بحجم لا يتجاوز 5 ميغابايت.';

  static String? receiptMime(Uint8List bytes, String extension) {
    if (bytes.isEmpty || bytes.length > maxBytes) return null;
    bool matches(List<int> signature, [int offset = 0]) {
      if (bytes.length < offset + signature.length) return false;
      for (var i = 0; i < signature.length; i++) {
        if (bytes[offset + i] != signature[i]) return false;
      }
      return true;
    }

    return switch (extension.toLowerCase()) {
      'jpg' || 'jpeg' when matches([255, 216, 255]) => 'image/jpeg',
      'png' when matches([137, 80, 78, 71, 13, 10, 26, 10]) => 'image/png',
      'webp'
          when matches(ascii.encode('RIFF')) &&
              matches(ascii.encode('WEBP'), 8) =>
        'image/webp',
      _ => null,
    };
  }

  bool isReceiptReference(String? value) {
    final prefix =
        '$_baseUrl/storage/v1/object/authenticated/$bucket/receipts/';
    return value != null &&
        value.startsWith(prefix) &&
        RegExp(r'^[A-Za-z0-9_-]{24}[.](jpe?g|png|webp)$')
            .hasMatch(value.substring(prefix.length));
  }

  OfraOrderSubmitService({required this.supabaseUrl, required this.anonKey});

  String get _baseUrl => supabaseUrl.replaceAll(RegExp(r'/+$'), '');

  Future<String?> uploadReceiptBytes({
    required Uint8List bytes,
    required String fileExtension,
    String mimeType = 'image/jpeg',
  }) async {
    final cleanExt = fileExtension.toLowerCase();
    if (receiptMime(bytes, cleanExt) != mimeType) {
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
