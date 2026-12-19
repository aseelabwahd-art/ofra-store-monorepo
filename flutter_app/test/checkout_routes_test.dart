import 'dart:ui' show PointerDeviceKind;

import 'package:dio/dio.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:ofra_store_app/core/sync/ofra_order_submit_service.dart';
import 'package:ofra_store_app/features/checkout/presentation/screens/payment_carousel.dart';
import 'package:ofra_store_app/features/checkout/presentation/viewmodels/checkout_viewmodel.dart';
import 'package:ofra_store_app/features/auth/data/datasources/auth_remote_datasource.dart';
import 'package:ofra_store_app/features/products/presentation/viewmodels/products_viewmodel.dart';
import 'package:ofra_store_app/features/products/data/product_model.dart';
import 'package:ofra_store_app/features/storefront/presentation/screens/storefront_home_screen.dart';

import 'storefront_test.dart' show fixture;

class _Uploader extends OfraOrderSubmitService {
  _Uploader() : super(supabaseUrl: 'https://test.invalid', anonKey: 'test');
  int attempts = 0;
  @override
  Future<String?> uploadReceiptBytes({
    required Uint8List bytes,
    required String fileExtension,
    String mimeType = 'image/jpeg',
  }) async {
    expect(bytes, [1, 2]);
    expect(mimeType, 'image/png');
    return ++attempts == 1 ? null : 'https://test.invalid/receipts/test.png';
  }
}

Dio client(dynamic Function(RequestOptions) response) {
  final dio = Dio();
  dio.interceptors.add(
    InterceptorsWrapper(
      onRequest: (options, handler) {
        final data = response(options);
        if (data is DioException) {
          handler.reject(data);
        } else {
          handler.resolve(
            Response(requestOptions: options, data: data, statusCode: 200),
          );
        }
      },
    ),
  );
  return dio;
}

void main() {
  test(
    'Transfer blocks missing and failed uploads, reuses URL after 400',
    () async {
      final uploads = _Uploader();
      final requests = <Map>[];
      final dio = client((r) {
        expect(r.uri.path, '/api/orders');
        requests.add(r.data);
        if (requests.length == 1) {
          return DioException.badResponse(
            statusCode: 400,
            requestOptions: r,
            response: Response(
              requestOptions: r,
              statusCode: 400,
              data: {'error': 'Payment receipt is required'},
            ),
          );
        }
        return {
          'ok': true,
          'order': {'order_number': 'ORD-1', 'total_amount': 1700},
        };
      });
      final scope = ProviderContainer(
        overrides: [
          dioProvider.overrideWithValue(dio),
          orderSubmitServiceProvider.overrideWithValue(uploads),
        ],
      );
      addTearDown(scope.dispose);
      scope
          .read(cartProvider.notifier)
          .addItem(
            ProductModel.fromJson({
              'id': 'p',
              'stock_quantity': 3,
              'base_price': 100,
            }),
            quantity: 2,
          );
      final vm = scope.read(checkoutViewModelProvider.notifier);
      vm
        ..setCustomerName('Test')
        ..setPhone('777000000')
        ..setAddressDetails('Street')
        ..setPaymentMethod('transfer_wallet');
      expect(await vm.submitOrder(), isFalse);
      vm.setReceiptImage(
        bytes: Uint8List.fromList([1, 2]),
        fileName: 'test.png',
      );
      expect(scope.read(checkoutViewModelProvider).errorMessage, isNull);
      expect(await vm.submitOrder(), isFalse);
      expect(requests, isEmpty);
      expect(await vm.submitOrder(), isFalse);
      expect(
        scope.read(checkoutViewModelProvider).errorMessage,
        contains('إيصال'),
      );
      expect(scope.read(cartProvider), isNotEmpty);
      expect(await vm.submitOrder(), isTrue);
      expect(uploads.attempts, 2);
      expect(scope.read(cartProvider), isEmpty);
      final body = requests.last;
      expect(body['receipt_url'], 'https://test.invalid/receipts/test.png');
      expect(body['payment_receipt_url'], body['receipt_url']);
      expect(body['total_yer'], 1700);
      expect(body['items'].single['quantity'], 2);
      expect(body['currency'], 'YER');
    },
  );

  test('SMS and WhatsApp use phone auth with verified session', () async {
    final channels = <String>[];
    final remote = AuthRemoteDataSource(
      client((r) {
        expect(r.headers['apikey'], isNotEmpty);
        expect(r.data['phone'], '+967777000000');
        if (r.uri.path == '/auth/v1/otp') {
          channels.add(r.data['channel']);
          return {};
        }
        expect(r.uri.path, '/auth/v1/verify');
        expect(r.data['type'], 'sms');
        return {
          'access_token': 'example',
          'user': {'id': 'u', 'phone': '967777000000'},
        };
      }),
    );
    for (final channel in ['sms', 'whatsapp']) {
      await remote.requestOtp(phone: '777000000', channel: channel);
      expect(
        (await remote.confirmOtp(
          phone: '777000000',
          code: '123456',
          channel: channel,
        ))['user_id'],
        'u',
      );
    }
    expect(channels, ['sms', 'whatsapp']);
  });
  test('OTP rate limit and timeout are translated', () async {
    for (final limited in [true, false]) {
      final remote = AuthRemoteDataSource(
        client(
          (r) => DioException(
            requestOptions: r,
            type: limited
                ? DioExceptionType.badResponse
                : DioExceptionType.receiveTimeout,
            response: limited
                ? Response(requestOptions: r, statusCode: 429)
                : null,
          ),
        ),
      );
      await expectLater(
        remote.requestOtp(phone: '777000000', channel: 'sms'),
        throwsA(
          isA<OtpFailure>()
              .having((e) => e.retryAfter, 'retry', limited ? 60 : 0)
              .having((e) => e.message, 'Arabic', contains('ال')),
        ),
      );
    }
  });

  testWidgets(
    'Multiple numbers share a card with copy, mouse and touch scrolling',
    (t) async {
      String? copied;
      final messenger = t.binding.defaultBinaryMessenger;
      messenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
        if (call.method == 'Clipboard.setData') copied = call.arguments['text'];
        return null;
      });
      addTearDown(
        () => messenger.setMockMethodCallHandler(SystemChannels.platform, null),
      );
      final dio = client(
        (r) => [
          {
            'payment_accounts': [
              {
                'name': 'Bank',
                'accounts': [
                  '001',
                  {'number': '002', 'currency': 'SAR'},
                  '003',
                ],
              },
              {'name': 'Wallet', 'account_number': '011'},
            ],
          },
        ],
      );
      await t.pumpWidget(
        ProviderScope(
          overrides: [dioProvider.overrideWithValue(dio)],
          child: const MaterialApp(
            home: Scaffold(
              body: SizedBox(width: 320, child: PaymentCarousel()),
            ),
          ),
        ),
      );
      await t.pumpAndSettle();
      expect(find.text('SAR'), findsOneWidget);
      expect(find.byIcon(Icons.copy), findsNWidgets(4));
      await t.tap(find.byIcon(Icons.copy).at(1));
      await t.pumpAndSettle();
      expect(copied, '002');
      expect(find.text('تم نسخ رقم الحساب'), findsOneWidget);
      await t.drag(
        find.byType(SingleChildScrollView).first,
        const Offset(-380, 0),
        kind: PointerDeviceKind.mouse,
      );
      await t.pumpAndSettle();
      expect(find.text('Wallet').hitTestable(), findsOneWidget);
      await t.drag(
        find.byType(SingleChildScrollView).first,
        const Offset(380, 0),
      );
      await t.pumpAndSettle();
      expect(find.text('Bank').hitTestable(), findsOneWidget);
    },
  );

  testWidgets('Newsletter validates and posts normalized email to Supabase', (
    t,
  ) async {
    final calls = <RequestOptions>[];
    final dio = client((r) {
      calls.add(r);
      return {'ok': true};
    });
    await t.pumpWidget(
      ProviderScope(
        overrides: [dioProvider.overrideWithValue(dio)],
        child: MaterialApp(
          home: StorefrontHomeScreen(repository: fixture({'settings': {}})),
        ),
      ),
    );
    await t.pumpAndSettle();
    final input = find.widgetWithText(TextField, 'البريد الإلكتروني');
    await t.ensureVisible(input);
    await t.enterText(input, 'a@');
    await t.tap(find.text('اشتراك'));
    await t.pumpAndSettle();
    expect(calls, isEmpty);
    await t.enterText(input, 'A@Example.org');
    await t.tap(find.text('اشتراك'));
    await t.pumpAndSettle();
    expect(calls.single.uri.path, '/rest/v1/rpc/ofra_subscribe');
    expect(calls.single.data, {'p_email': 'a@example.org'});
    expect(find.textContaining('تم تسجيل اشتراكك'), findsOneWidget);
  });
}
