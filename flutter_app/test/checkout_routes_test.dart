import 'dart:async';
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
import 'package:ofra_store_app/features/products/data/product_repository.dart';
import 'package:ofra_store_app/features/storefront/presentation/screens/storefront_home_screen.dart';

import 'package:ofra_store_app/features/auth/domain/models/auth_user.dart';
import 'package:ofra_store_app/features/auth/domain/repositories/auth_repository.dart';
import 'package:ofra_store_app/features/auth/presentation/viewmodels/auth_viewmodel.dart';
import 'package:ofra_store_app/features/checkout/presentation/screens/checkout_screen.dart';
import 'package:ofra_store_app/features/checkout/data/order_model.dart';
import 'package:ofra_store_app/features/checkout/data/order_repository.dart';
import 'package:ofra_store_app/core/constants/api_constants.dart';
import 'package:ofra_store_app/core/network/dio_client.dart';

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
    expect(bytes, [71, 73, 70, 56, 57, 97]);
    expect(mimeType, 'image/gif');
    return ++attempts == 1
        ? null
        : 'https://test.invalid/storage/v1/object/authenticated/payment-receipts/receipts/abcdefghijklmnopqrstuvwx.gif';
  }
}

Dio client(dynamic Function(RequestOptions) response, {String baseUrl = ''}) {
  final dio = Dio(BaseOptions(baseUrl: baseUrl));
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

class _Account extends Fake implements AuthRepository {
  final saved = Completer<AuthUser?>();
  final changes = StreamController<AuthUser?>.broadcast(sync: true);
  @override
  Stream<AuthUser?> get sessionChanges => changes.stream;
  @override
  Future<AuthUser?> getSavedSession() => saved.future;
  @override
  Future<String> accountToken() async => 'test-token';
  @override
  void cancelRecovery() {}
}

void main() {
  test('a failed products request does not block the orders POST', () async {
    final dio = DioClient.create()..options.baseUrl = 'https://checkout.test';
    final sent = <String>[];
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          sent.add(options.path);
          if (options.method == 'GET') {
            handler.reject(DioException(requestOptions: options), true);
          } else {
            handler.resolve(Response(requestOptions: options, statusCode: 201));
          }
        },
      ),
    );
    await expectLater(dio.get('/api/products'), throwsA(isA<DioException>()));
    expect((await dio.post('/api/orders')).statusCode, 201);
    expect(sent, ['/api/products', '/api/orders']);
  });

  test('Worker API origin is build-configurable and shared by its routes', () {
    final configured = Uri.parse(
      const String.fromEnvironment(
        'OFRA_API_BASE_URL',
        defaultValue: 'https://api.ofrastore.com',
      ),
    );
    expect(ApiConstants.baseUrl, configured.origin);
    expect(ApiConstants.productsEndpoint, '/api/products');
    expect(ApiConstants.ordersEndpoint, '/api/orders');
  });

  test('order payload matches Worker aliases and receipt contract', () {
    final item = OrderItemInput(
      productId: '00000000-0000-4000-8000-000000000001',
      nameAr: 'منتج',
      quantity: 2,
      unitPriceYer: 100,
    );
    final cod = CreateOrderRequest(
      customerName: 'Buyer',
      phone: '+967777000000',
      governorate: 'صنعاء',
      addressDetails: 'شارع السوق',
      currency: 'YER',
      paymentMethod: 'cod',
      shippingYer: 1500,
      items: [item],
    ).toJson();

    expect(cod['customer_name'], 'Buyer');
    expect(cod['customer_phone'], '+967777000000');
    expect(cod['phone'], cod['customer_phone']);
    expect(cod['shipping_address'], {
      'governorate': 'صنعاء',
      'full_address': 'شارع السوق',
    });
    expect(cod['governorate'], 'صنعاء');
    expect(cod['address_details'], 'شارع السوق');
    expect(cod['currency_code'], 'YER');
    expect(cod['currency'], cod['currency_code']);
    expect(cod['payment_method'], 'cod');
    expect(cod['subtotal_yer'], 200);
    expect(cod['shipping_yer'], 1500);
    expect(cod['total_yer'], 1700);
    expect(cod['items'], [
      {
        'product_id': '00000000-0000-4000-8000-000000000001',
        'quantity': 2,
        'name_ar': 'منتج',
        'unit_price_yer': 100,
        'total_price_yer': 200,
      },
    ]);

    const receipt =
        'https://project.test/storage/v1/object/authenticated/payment-receipts/receipts/abcdefghijklmnopqrstuvwx.png';
    final transfer = CreateOrderRequest(
      accountTicket: 'ticket',
      customerName: 'Buyer',
      phone: '777000000',
      governorate: 'عدن',
      shippingZoneId: 'aden-mansoura',
      shippingZoneName: 'المنصورة',
      addressDetails: 'شارع السوق',
      currency: 'SAR',
      paymentMethod: 'transfer_wallet',
      receiptUrl: receipt,
      shippingYer: 3500,
      items: [item],
    ).toJson();
    expect(transfer['shipping_address'], {
      'account_ticket': 'ticket',
      'governorate': 'عدن',
      'shipping_zone_id': 'aden-mansoura',
      'shipping_zone_name': 'المنصورة',
      'full_address': 'شارع السوق',
    });
    expect(transfer['receipt_url'], receipt);
    expect(transfer['payment_receipt_url'], receipt);
    expect(transfer['currency'], transfer['currency_code']);
  });

  test(
    'product detail GET uses the shared API origin and encoded slug route',
    () async {
      const slug = 'ladore-bakhoor-classic-lafareen-200ml';
      final repository = ProductRepository(
        client((request) {
          expect(request.method, 'GET');
          expect(
            request.uri.toString(),
            '${ApiConstants.baseUrl}/api/products/${Uri.encodeComponent(slug)}',
          );
          return {
            'ok': true,
            'product': {
              'id': '00000000-0000-4000-8000-000000000001',
              'slug': slug,
              'name_ar': 'بخور',
              'base_price': 100,
              'stock_quantity': 2,
            },
          };
        }, baseUrl: ApiConstants.baseUrl),
      );

      expect((await repository.getProductBySlug(slug)).slug, slug);
    },
  );

  test('order connection failures warn before retrying', () {
    expect(
      orderError(null, null, noResponse: true),
      contains('قد يكون الطلب وصل دون تأكيد'),
    );
    expect(
      orderError({'error': 'Payment receipt is required'}, 400),
      contains('إيصال'),
    );
    expect(
      orderError({
        'error':
            'Missing SUPABASE_URL or SUPABASE_ANON_KEY in Worker variables',
      }, 500),
      contains('SUPABASE_URL وSUPABASE_ANON_KEY'),
    );
    expect(
      orderError({
        'error': 'Missing SUPABASE_SERVICE_ROLE_KEY in Worker variables',
      }, 500),
      contains('إدارة المتجر'),
    );
    expect(
      orderError({'error': 'invalid_receipt'}, 400),
      contains('ارفع صورة جديدة'),
    );
    expect(orderError(null, null, timeout: true), contains('انتهت مهلة'));
    expect(orderError({'error': 'upstream_timeout'}, 504), contains('504'));
  });

  test('unavailable variants cannot add the parent product to the cart', () {
    final noOptions = ProductModel.fromJson({
      'id': '00000000-0000-4000-8000-000000000001',
      'name_ar': 'منتج بخيارات',
      'has_variants': true,
      'stock_quantity': 5,
      'base_price': 100,
      'variants': [],
    });
    expect(noOptions.hasVariants, isTrue);
    expect(noOptions.isInStock, isFalse);

    final inactiveOptions = ProductModel.fromJson({
      'id': '00000000-0000-4000-8000-000000000002',
      'name_ar': 'منتج بخيارات معطلة',
      'has_variants': true,
      'stock_quantity': 5,
      'base_price': 100,
      'variants': [
        {'id': 'inactive', 'name': 'غير متاح', 'is_active': 'false'},
      ],
    });
    expect(inactiveOptions.variants, isEmpty);
    expect(inactiveOptions.isInStock, isFalse);
  });

  test('empty variant IDs are omitted from order item payloads', () {
    final item = const OrderItemInput(
      productId: '00000000-0000-4000-8000-000000000001',
      variantId: ' ',
      variantName: 'Red',
      nameAr: 'منتج',
      quantity: 1,
      unitPriceYer: 100,
    ).toJson();
    expect(item.containsKey('variant_id'), isFalse);
    expect(item['variant_name'], 'Red');
  });

  test('Worker validation errors explain the field requirements', () {
    final invalidOrder = orderError({'error': 'invalid_order'}, 400);
    expect(invalidOrder, contains('150'));
    expect(invalidOrder, contains('7 إلى 15'));
    expect(invalidOrder, contains('1000'));
    expect(invalidOrder, contains('YER أو SAR أو USD'));
    expect(invalidOrder, contains('صنعاء وأمانة العاصمة'));

    expect(
      orderError({'error': 'invalid_variant'}, 400),
      contains('أزل هذا العنصر وحده'),
    );
    expect(
      orderError({
        'error': 'invalid_variant',
        'message': 'تغيّر أحد خيارات منتج في السلة. أزل هذا العنصر وحده، ثم أعد اختيار الخيار المتاح من صفحة المنتج وأضفه مجدداً؛ اترك بقية السلة كما هي.',
      }, 400),
      contains('اترك بقية السلة كما هي'),
    );
    expect(orderError({'error': 'total_changed'}, 400), contains('رسوم الشحن'));
    expect(orderError({'error': 'invalid_coupon'}, 422), contains('كود الخصم'));
    expect(
      orderError({'error': 'cod_unavailable'}, 422),
      contains('صنعاء وأمانة العاصمة'),
    );
    expect(
      orderError({'error': 'shipping_zone_required'}, 400),
      contains('اختر منطقة مفعّلة'),
    );
    expect(
      orderError({'error': 'invalid_shipping_zone'}, 400),
      contains('المنطقة المختارة غير صالحة'),
    );
    expect(
      orderError({'error': 'invalid_shipping_area'}, 400),
      contains('120 حرفاً'),
    );
    expect(
      orderError({
        'error': 'receipt_used',
        'message': 'هذا الإيصال مستخدم بالفعل',
      }, 400),
      contains('هذا الإيصال مستخدم بالفعل'),
    );
  });

  test('checkout payment methods follow the selected governorate', () {
    final scope = ProviderContainer();
    addTearDown(scope.dispose);
    final vm = scope.read(checkoutViewModelProvider.notifier);

    expect(scope.read(checkoutViewModelProvider).isCodAllowed, isTrue);
    expect(scope.read(checkoutViewModelProvider).paymentMethod, 'cod');
    vm.setGovernorate('عدن');
    expect(scope.read(checkoutViewModelProvider).isCodAllowed, isFalse);
    expect(
      scope.read(checkoutViewModelProvider).paymentMethod,
      'transfer_wallet',
    );
    vm.setPaymentMethod('cod');
    expect(
      scope.read(checkoutViewModelProvider).paymentMethod,
      'transfer_wallet',
    );

    vm.setGovernorate('صنعاء');
    expect(scope.read(checkoutViewModelProvider).isCodAllowed, isTrue);
    expect(
      scope.read(checkoutViewModelProvider).paymentMethod,
      'transfer_wallet',
    );
    vm.setPaymentMethod('cod');
    expect(scope.read(checkoutViewModelProvider).paymentMethod, 'cod');
  });

  test(
    'shipping area price applies and changing governorate clears the area',
    () async {
      final scope = ProviderContainer(
        overrides: [
          dioProvider.overrideWithValue(
            client((request) {
              expect(request.uri.path, ApiConstants.settingsEndpoint);
              return {
                'ok': true,
                'governorates': [
                  {
                    'governorate': 'عدن',
                    'fee_yer': 3200,
                    'is_active': true,
                    'areas': [
                      {
                        'id': 'aden-mansoura',
                        'name': 'المنصورة',
                        'fee_yer': 2100,
                        'is_active': true,
                      },
                    ],
                  },
                  {
                    'governorate': 'تعز',
                    'fee_yer': 4100,
                    'is_active': true,
                    'areas': [],
                  },
                ],
              };
            }),
          ),
        ],
      );
      addTearDown(scope.dispose);
      final vm = scope.read(checkoutViewModelProvider.notifier);
      await vm.loadShippingSettings();
      vm.setGovernorate('عدن');
      expect(
        scope.read(checkoutViewModelProvider).availableShippingAreas,
        hasLength(1),
      );
      vm.setShippingArea('aden-mansoura');
      expect(scope.read(checkoutViewModelProvider).shippingYer, 2100);
      expect(
        scope.read(checkoutViewModelProvider).shippingZoneId,
        'aden-mansoura',
      );

      vm.setGovernorate('تعز');
      final state = scope.read(checkoutViewModelProvider);
      expect(state.shippingZoneId, isNull);
      expect(state.availableShippingAreas, isEmpty);
      expect(state.shippingYer, 4100);

      vm
        ..setGovernorate('عدن')
        ..setShippingArea(CheckoutState.otherShippingAreaOption)
        ..setCustomAreaName('الميدان');
      final otherAreaState = scope.read(checkoutViewModelProvider);
      expect(otherAreaState.isOtherShippingArea, isTrue);
      expect(otherAreaState.shippingZoneId, isNull);
      expect(otherAreaState.shippingYer, 3200);
      expect(otherAreaState.customAreaName, 'الميدان');
      final otherAreaPayload = CreateOrderRequest(
        customerName: 'Buyer',
        phone: '777000000',
        governorate: 'عدن',
        customAreaName: otherAreaState.customAreaName,
        addressDetails: 'Street',
        currency: 'YER',
        paymentMethod: 'cod',
        shippingYer: otherAreaState.shippingYer,
        items: const [
          OrderItemInput(
            productId: '00000000-0000-4000-8000-000000000001',
            nameAr: 'منتج',
            quantity: 1,
            unitPriceYer: 100,
          ),
        ],
      ).toJson();
      expect(
        otherAreaPayload['shipping_address']['custom_area_name'],
        'الميدان',
      );
      expect(
        otherAreaPayload['shipping_address'].containsKey('shipping_zone_id'),
        isFalse,
      );

      vm.setGovernorate('تعز');
      final changedGovernorate = scope.read(checkoutViewModelProvider);
      expect(changedGovernorate.isOtherShippingArea, isFalse);
      expect(changedGovernorate.customAreaName, isEmpty);
      expect(changedGovernorate.shippingZoneId, isNull);
      expect(changedGovernorate.shippingYer, 4100);
    },
  );

  testWidgets('checkout region menu lists active areas and Other last', (
    t,
  ) async {
    final scope = ProviderContainer(
      overrides: [
        dioProvider.overrideWithValue(
          client((request) {
            if (request.uri.path != ApiConstants.settingsEndpoint) return [];
            return {
              'ok': true,
              'governorates': ApiConstants.governorates
                  .map(
                    (name) => {
                      'governorate': name,
                      'fee_yer': name == 'عدن' ? 3200 : 1500,
                      'is_active': true,
                      'areas': name == 'عدن'
                          ? [
                              {
                                'id': 'aden-mansoura',
                                'name': 'المنصورة',
                                'fee_yer': 2100,
                                'is_active': true,
                              },
                            ]
                          : [],
                    },
                  )
                  .toList(),
            };
          }),
        ),
      ],
    );
    addTearDown(scope.dispose);
    scope
        .read(cartProvider.notifier)
        .addItem(
          ProductModel.fromJson({
            'id': '00000000-0000-4000-8000-000000000001',
            'name_ar': 'منتج',
            'stock_quantity': 1,
            'base_price': 100,
          }),
        );
    await t.pumpWidget(
      UncontrolledProviderScope(
        container: scope,
        child: const MaterialApp(home: CheckoutScreen()),
      ),
    );
    await t.pumpAndSettle();
    final governorateDropdown = find
        .byType(DropdownButtonFormField<String>)
        .first;
    await t.tap(governorateDropdown);
    await t.pumpAndSettle();
    await t.tap(find.text('عدن').last);
    await t.pumpAndSettle();

    final regionDropdown = find.byType(DropdownButtonFormField<String>).last;
    await t.ensureVisible(regionDropdown);
    await t.tap(regionDropdown);
    await t.pumpAndSettle();
    expect(find.textContaining('المنصورة'), findsOneWidget);
    expect(find.text('أخرى'), findsOneWidget);
    await t.tap(find.text('أخرى').last);
    await t.pumpAndSettle();
    expect(find.byKey(const ValueKey('custom-area-عدن')), findsOneWidget);
  });

  test(
    'order HTTP and timeout failures always release the submit state',
    () async {
      ProviderContainer scopeFor(OrderRepository repository) {
        final scope = ProviderContainer(
          overrides: [orderRepositoryProvider.overrideWithValue(repository)],
        );
        scope
            .read(cartProvider.notifier)
            .addItem(
              ProductModel.fromJson({
                'id': '00000000-0000-4000-8000-000000000001',
                'name_ar': 'منتج',
                'stock_quantity': 1,
                'base_price': 100,
              }),
            );
        final vm = scope.read(checkoutViewModelProvider.notifier);
        vm
          ..setCustomerName('Buyer')
          ..setPhone('777000000')
          ..setAddressDetails('Street');
        return scope;
      }

      final failedOptions = DioException(
        requestOptions: RequestOptions(path: ApiConstants.ordersEndpoint),
        response: Response(
          requestOptions: RequestOptions(path: ApiConstants.ordersEndpoint),
          statusCode: 500,
          data: {'error': 'internal_error'},
        ),
      );
      final failedScope = scopeFor(
        OrderRepository(
          client((_) => failedOptions),
          requestTimeout: const Duration(milliseconds: 100),
        ),
      );
      addTearDown(failedScope.dispose);
      final failedVm = failedScope.read(checkoutViewModelProvider.notifier);
      final failedRequest = failedVm.submitOrder();
      expect(failedScope.read(checkoutViewModelProvider).isSubmitting, isTrue);
      expect(await failedRequest, isFalse);
      expect(failedScope.read(checkoutViewModelProvider).isSubmitting, isFalse);
      expect(
        failedScope.read(checkoutViewModelProvider).errorMessage,
        contains('500'),
      );

      final delayedDio = Dio(BaseOptions(baseUrl: ApiConstants.baseUrl));
      delayedDio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (options, handler) {
            Timer(const Duration(milliseconds: 40), () {
              handler.resolve(
                Response(
                  requestOptions: options,
                  statusCode: 201,
                  data: {'ok': true, 'persisted': true, 'order_number': 'late'},
                ),
              );
            });
          },
        ),
      );
      final timeoutScope = scopeFor(
        OrderRepository(
          delayedDio,
          requestTimeout: const Duration(milliseconds: 5),
        ),
      );
      addTearDown(timeoutScope.dispose);
      final timeoutVm = timeoutScope.read(checkoutViewModelProvider.notifier);
      expect(await timeoutVm.submitOrder(), isFalse);
      expect(
        timeoutScope.read(checkoutViewModelProvider).isSubmitting,
        isFalse,
      );
      expect(
        timeoutScope.read(checkoutViewModelProvider).errorMessage,
        contains('انتهت مهلة'),
      );
      await Future<void>.delayed(const Duration(milliseconds: 50));
      expect(timeoutScope.read(cartProvider), isNotEmpty);
    },
  );

  test(
    'checkout rejects Worker field limits before making a request',
    () async {
      var requests = 0;
      final scope = ProviderContainer(
        overrides: [
          dioProvider.overrideWithValue(
            client((_) {
              requests++;
              return {};
            }),
          ),
        ],
      );
      addTearDown(scope.dispose);
      scope
          .read(cartProvider.notifier)
          .addItem(
            ProductModel.fromJson({
              'id': '00000000-0000-4000-8000-000000000001',
              'name_ar': 'منتج',
              'stock_quantity': 1,
              'base_price': 100,
            }),
          );
      final vm = scope.read(checkoutViewModelProvider.notifier);
      vm
        ..setPhone('777000000')
        ..setAddressDetails('شارع السوق')
        ..setCustomerName('ن' * 151);

      expect(await vm.submitOrder(), isFalse);
      expect(
        scope.read(checkoutViewModelProvider).errorMessage,
        contains('150'),
      );

      vm
        ..setCustomerName('المستلم')
        ..setAddressDetails('ش' * 1001);
      expect(await vm.submitOrder(), isFalse);
      expect(
        scope.read(checkoutViewModelProvider).errorMessage,
        contains('1000'),
      );

      vm
        ..setAddressDetails('شارع السوق')
        ..setGovernorate('محافظة غير معتمدة');
      expect(await vm.submitOrder(), isFalse);
      expect(
        scope.read(checkoutViewModelProvider).errorMessage,
        contains('اختر محافظة صحيحة'),
      );
      expect(requests, 0);
    },
  );

  testWidgets('403 pauses polling and retry restores orders and addresses', (
    t,
  ) async {
    int calls = 0;
    await t.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: AccountOrders(
            live: false,
            contact: 'buyer@example.org',
            load: () async {
              if (++calls == 1) {
                final req = RequestOptions(path: '/ofra_my_account');
                throw DioException(
                  requestOptions: req,
                  response: Response(requestOptions: req, statusCode: 403),
                );
              }
              return {
                'orders': [
                  <String, dynamic>{
                    'order_number': 'ORD-1',
                    'order_status': 'preparing',
                  },
                ],
                'addresses': [
                  <String, dynamic>{
                    'governorate': 'صنعاء',
                    'full_address': 'الزبيري',
                  },
                ],
              };
            },
          ),
        ),
      ),
    );
    await t.pumpAndSettle();
    await t.pump(const Duration(seconds: 60));
    expect(calls, 1);
    await t.tap(find.textContaining('تعذّر الوصول'));
    await t.pumpAndSettle();
    expect(find.text('قيد التجهيز'), findsOneWidget);
    expect(find.text('صنعاء، الزبيري'), findsOneWidget);
    await t.pumpWidget(const SizedBox());
  });
  testWidgets('account refresh moves delivered orders to history', (t) async {
    var status = 'preparing';
    await t.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: AccountOrders(
            live: false,
            contact: '',
            load: () async => {
              'email': 'account@example.org',
              'full_name': 'Account Owner',
              'orders': [
                <String, dynamic>{
                  'order_number': 'ORD-1',
                  'order_status': status,
                },
              ],
            },
          ),
        ),
      ),
    );
    await t.pumpAndSettle();
    expect(find.text('Account Owner'), findsOneWidget);
    expect(find.text('account@example.org'), findsOneWidget);
    expect(find.text('قيد التجهيز'), findsOneWidget);
    expect(find.text('الطلبات الحالية'), findsOneWidget);
    status = 'delivered';
    await t.pump(const Duration(seconds: 30));
    await t.pumpAndSettle();
    expect(find.text('تم التسليم'), findsOneWidget);
    expect(find.text('الطلبات السابقة'), findsOneWidget);
    expect(find.text('الطلبات الحالية'), findsNothing);
    await t.pumpWidget(const SizedBox());
  });
  testWidgets(
    'checkout prefills restored contact and submits the edited values',
    (t) async {
      await t.binding.setSurfaceSize(const Size(397, 509));
      addTearDown(() => t.binding.setSurfaceSize(null));
      final account = _Account();
      addTearDown(account.changes.close);
      Map? submitted;
      String? authorization;
      final dio = client((r) {
        if (r.uri.path == ApiConstants.settingsEndpoint) {
          return {
            'ok': true,
            'governorates': ApiConstants.governorates
                .map(
                  (name) => {
                    'governorate': name,
                    'fee_yer': ApiConstants.isSanaaOrCapital(name)
                        ? 1500
                        : 3500,
                    'is_active': true,
                    'areas': [],
                  },
                )
                .toList(),
          };
        }
        if (r.uri.path == '/api/orders') {
          authorization = r.headers['Authorization'];
          submitted = r.data;
          return {
            'ok': true,
            'persisted': true,
            'order': {'order_number': 'ORD-1', 'total_amount': 1600},
          };
        }
        if (r.uri.path.endsWith('/ofra_my_account')) {
          return {
            'ok': true,
            'addresses': [
              {'full_address': 'Home'},
            ],
          };
        }
        if (r.uri.path.endsWith('/ofra_checkout_ticket')) return 'ticket';
        return [];
      });
      final scope = ProviderContainer(
        overrides: [
          authRepositoryProvider.overrideWithValue(account),
          dioProvider.overrideWithValue(dio),
        ],
      );
      addTearDown(scope.dispose);
      final product = ProductModel.fromJson({
        'id': 'p',
        'name_ar': 'Item',
        'stock_quantity': 3,
        'base_price': 100,
      });
      scope.read(cartProvider.notifier).addItem(product);
      await t.pumpWidget(
        UncontrolledProviderScope(
          container: scope,
          child: const MaterialApp(home: CheckoutScreen()),
        ),
      );
      await t.pumpAndSettle();
      final fields = find.byType(TextField);
      String value(int i) => t.widget<TextField>(fields.at(i)).controller!.text;
      expect(value(0), isEmpty);
      account.saved.complete(
        const AuthUser(
          id: 'a',
          name: 'Customer',
          email: 'buyer@example.org',
          contactPhone: '+967777000000',
        ),
      );
      await t.pumpAndSettle();
      expect(value(0), 'Customer');
      expect(value(2), 'Home');
      expect(value(1), '+967777000000');
      await t.enterText(fields.first, 'Recipient');
      await t.enterText(fields.at(1), '777000001');
      scope.read(cartProvider.notifier).addItem(product);
      await t.pumpAndSettle();
      expect(value(0), 'Recipient');
      expect(value(1), '777000001');
      final request = scope
          .read(checkoutViewModelProvider.notifier)
          .submitOrder();
      await t.pumpAndSettle();
      expect(
        await request,
        isTrue,
        reason: scope.read(checkoutViewModelProvider).errorMessage,
      );
      expect(authorization, 'Bearer test-token');
      expect(submitted!['shipping_address']['account_ticket'], 'ticket');
      expect(submitted!['customer_email'], 'buyer@example.org');
      expect(submitted!['email'], 'buyer@example.org');
      expect(submitted!['customer_name'], 'Recipient');
      expect(submitted!['customer_phone'], '777000001');
      expect(scope.read(authViewModelProvider).user!.name, 'Customer');
    },
  );

  test(
    'verified profile selects default address and protects edits and logout',
    () async {
      final account = _Account();
      addTearDown(account.changes.close);
      final dio = client((r) {
        expect(r.headers['Authorization'], 'Bearer test-token');
        return {
          'ok': true,
          'full_name': 'Saved',
          'addresses': [
            {'full_address': 'Old', 'governorate': 'صنعاء'},
            {
              'full_address': 'Default',
              'governorate': 'عدن',
              'is_default': true,
            },
          ],
        };
      });
      final scope = ProviderContainer(
        overrides: [
          authRepositoryProvider.overrideWithValue(account),
          dioProvider.overrideWithValue(dio),
        ],
      );
      addTearDown(scope.dispose);
      final vm = scope.read(checkoutViewModelProvider.notifier);
      CheckoutState draft() => scope.read(checkoutViewModelProvider);
      vm.setCustomerName('Manual');
      account.saved.complete(const AuthUser(id: 'u', phone: '967777000000'));
      await pumpEventQueue();
      expect(draft().customerName, 'Manual');
      expect(draft().phone, '967777000000');
      expect(draft().addressDetails, 'Default');
      expect(draft().governorate, 'عدن');
      expect(draft().paymentMethod, 'transfer_wallet');
      vm.resetAfterSuccess();
      vm.setAddressDetails('My address');
      await pumpEventQueue();
      expect(draft().customerName, 'Saved');
      expect(draft().addressDetails, 'My address');
      vm.resetAfterSuccess();
      account.changes.add(null);
      await pumpEventQueue();
      expect(draft().customerName, isEmpty);
      expect(draft().phone, isEmpty);
      expect(draft().addressDetails, isEmpty);
    },
  );

  test(
    'Transfer uploads a valid receipt and submits for manual review',
    () async {
      final uploads = _Uploader();
      final requests = <Map>[];
      final dio = client((r) {
        expect(r.uri.path, '/api/orders');
        requests.add(r.data);
        return {
          'ok': true,
          'persisted': true,
          'order': {
            'order_number': 'ORD-1',
            'order_status': 'pending_review',
            'total_amount': 1700,
          },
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
              'id': '00000000-0000-4000-8000-000000000001',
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
        bytes: Uint8List.fromList([71, 73, 70, 56, 57, 97]),
        fileName: 'test.gif',
        mimeType: 'image/gif',
      );
      expect(scope.read(checkoutViewModelProvider).errorMessage, isNull);
      expect(await vm.submitOrder(), isFalse);
      expect(requests, isEmpty);
      expect(
        scope.read(checkoutViewModelProvider).errorMessage,
        contains('الإيصال'),
      );
      expect(scope.read(cartProvider), isNotEmpty);
      expect(await vm.submitOrder(), isTrue);
      expect(uploads.attempts, 2);
      expect(requests, hasLength(1));
      expect(
        scope.read(checkoutViewModelProvider).submittedOrder?.status,
        'pending_review',
      );
      expect(scope.read(cartProvider), isEmpty);
      final body = requests.last;
      expect(
        body['receipt_url'],
        'https://test.invalid/storage/v1/object/authenticated/payment-receipts/receipts/abcdefghijklmnopqrstuvwx.gif',
      );
      expect(body['payment_receipt_url'], body['receipt_url']);
      expect(body['currency_code'], 'YER');
      expect(body['subtotal_yer'], 200);
      expect(body['shipping_yer'], 1500);
      expect(body['total_yer'], 1700);
      expect(
        body['items'].single['product_id'],
        '00000000-0000-4000-8000-000000000001',
      );
      expect(body['items'].single['quantity'], 2);
      expect(body['items'].single['unit_price_yer'], 100);
      expect(body['items'].single['total_price_yer'], 200);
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
              {'name': 'Third', 'account_number': '012'},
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
      expect(find.text('Bank').hitTestable(), findsOneWidget);
      expect(find.text('Wallet').hitTestable(), findsOneWidget);
      expect(find.text('Third').hitTestable(), findsNothing);
      expect(find.text('SAR'), findsOneWidget);
      expect(find.byIcon(Icons.copy), findsNWidgets(5));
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
      expect(find.text('Third').hitTestable(), findsOneWidget);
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
