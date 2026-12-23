import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:ofra_store_app/core/sync/ofra_order_submit_service.dart';

void main() {
  final service = OfraOrderSubmitService(
    supabaseUrl: 'https://db.test/',
    anonKey: 'sb_publishable_test',
  );
  final jpg = Uint8List.fromList([255, 216, 255, 224]);
  final gif = Uint8List.fromList([71, 73, 70, 56, 57, 97, 0, 0]);

  test('recognizes GIF receipts and infers an extension from MIME type', () {
    expect(OfraOrderSubmitService.receiptMime(gif, 'gif'), 'image/gif');
    expect(
      OfraOrderSubmitService.receiptExtension(
        gif,
        fileName: 'receipt',
        mimeType: 'image/gif',
      ),
      'gif',
    );
    expect(OfraOrderSubmitService.receiptMime(gif, 'svg'), isNull);
  });

  test('uploads once without upsert and stores a private reference', () async {
    await http.runWithClient(
      () async {
        final ref = await service.uploadReceiptBytes(
          bytes: jpg,
          fileExtension: 'JPG',
        );
        expect(service.isReceiptReference(ref), isTrue);
        expect(service.isReceiptReference('$ref?token=secret'), isFalse);
        expect(
          service.isReceiptReference(
            ref!.replaceFirst('db.test', 'other.test'),
          ),
          isFalse,
        );
        expect(
          service.isReceiptReference(
            ref.replaceFirst('authenticated', 'public'),
          ),
          isFalse,
        );
      },
      () => MockClient((request) async {
        expect(request.method, 'POST');
        expect(
          request.url.path,
          matches(
            r'^/storage/v1/object/payment-receipts/receipts/[a-zA-Z0-9_-]{24}\.jpg$',
          ),
        );
        expect(request.headers['Authorization'], isNull);
        expect(request.headers['x-upsert'], isNull);
        expect(request.headers['Content-Type'], 'image/jpeg');
        expect(request.bodyBytes, jpg);
        return http.Response('{}', 200);
      }),
    );
  });

  test(
    'rejects empty, oversized, mismatched and unsafe uploads before HTTP',
    () async {
      final oversized = Uint8List(OfraOrderSubmitService.maxBytes + 1)
        ..setAll(0, jpg);
      for (final (bytes, ext, mime) in [
        (Uint8List(0), 'jpg', 'image/jpeg'),
        (oversized, 'jpg', 'image/jpeg'),
        (jpg, 'png', 'image/png'),
        (jpg, 'jpg', 'image/png'),
        (jpg, '../jpg', 'image/jpeg'),
        (jpg, 'svg', 'image/svg+xml'),
      ]) {
        await expectLater(
          service.uploadReceiptBytes(
            bytes: bytes,
            fileExtension: ext,
            mimeType: mime,
          ),
          throwsFormatException,
        );
      }
    },
  );
}
