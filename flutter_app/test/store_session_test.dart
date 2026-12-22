import 'dart:async';
import 'dart:ui' show PointerDeviceKind;

import 'package:dio/dio.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:ofra_store_app/features/products/presentation/screens/product_card.dart';
import 'package:ofra_store_app/features/products/presentation/viewmodels/products_viewmodel.dart';
import 'package:ofra_store_app/features/storefront/data/store_session.dart';
import 'package:ofra_store_app/features/storefront/data/storefront_repository.dart';
import 'package:ofra_store_app/features/storefront/presentation/screens/storefront_home_screen.dart';

const layout = {
  'home_sections': [
    {'id': 's', 'title_ar': 'Section'},
  ],
};

Map<String, dynamic> item(String id) => {
  'id': id,
  'name_ar': id,
  'tags': [],
  'home_section_ids': ['s'],
  'stock_quantity': 2,
};

Dio fake(FutureOr<Object> Function(RequestOptions) respond) {
  final dio = Dio();
  dio.interceptors.add(
    InterceptorsWrapper(
      onRequest: (request, handler) async {
        expectSync(request.uri.toString(), isNot(contains('_rev')));
        final data = await respond(request);
        handler.resolve(Response(requestOptions: request, data: data));
      },
    ),
  );
  return dio;
}

void main() {
  test('card thumbnails resize Shopify images only', () {
    expect(
      cardImageUrl('https://cdn.shopify.com/a.jpg?v=1'),
      'https://cdn.shopify.com/a.jpg?v=1&width=360',
    );
    for (final url in [
      'https://cdn.shopify.com/a.jpg?signature=abc',
      'https://other.example/a.jpg',
    ]) {
      expect(cardImageUrl(url), url);
    }
  });

  test('direct listing shows linked products before a slow page and restores offline', () async {
    SharedPreferences.setMockInitialValues({});
    final started = Completer<void>();
    final gate = Completer<void>();
    final offsets = <int>[];
    final dio = fake((request) async {
      final table = request.uri.pathSegments.last;
      if (table == 'home_sections') return layout['home_sections']!;
      if (table != 'products') return [];
      final offset = request.queryParameters['offset'] as int;
      offsets.add(offset);
      expect(request.queryParameters['select'], contains('home_section_ids'));
      if (offset == 0) return [for (var i = 0; i < 48; i++) item('id-$i')];
      started.complete();
      await gate.future;
      return [item('last')];
    });
    final session = StoreSession(StorefrontRepository(dio, direct: true), dio);
    addTearDown(session.dispose);
    final fresh = session.refresh();
    await session.warm();
    await started.future;
    await fresh;
    expect(session.loadingRows, isTrue);
    expect(session.rows!.length, 48);
    expect(session.rows!.first['home_section_ids'], ['s']);
    gate.complete();
    await session.ensureRows();
    await pumpEventQueue();
    expect(offsets, [0, 48]);
    expect(session.rows!.last['id'], 'last');
    final offline = Dio();
    offline.interceptors.add(
      InterceptorsWrapper(
        onRequest: (r, h) => h.reject(DioException(requestOptions: r)),
      ),
    );
    final reopened = StoreSession(
      StorefrontRepository(offline, direct: true),
      offline,
    );
    addTearDown(reopened.dispose);
    final retry = reopened.refresh();
    await reopened.warm();
    await retry;
    await pumpEventQueue();
    expect(reopened.bundle.value!.sections.single['id'], 's');
    expect(reopened.rows!.first['id'], 'id-0');
    expect(reopened.listingError, isNotNull);
    expect(reopened.bundleError, isNotNull);
  });
  for (final mode in ['grid', 'horizontal']) {
    testWidgets('full width banner and balanced products in $mode', (t) async {
      await t.binding.setSurfaceSize(const Size(397, 509));
      addTearDown(() => t.binding.setSurfaceSize(null));
      const url = 'https://example.invalid/store';
      const key = NetworkImage(url);
      final frame = Completer<ImageInfo>();
      imageCache.putIfAbsent(
        key,
        () => OneFrameImageStreamCompleter(frame.future),
      );
      addTearDown(() => imageCache.evict(key));
      final dio = fake((request) {
        if (request.uri.path == '/api/storefront') {
          return {
            'banners': [
              {'image_url': url},
              {'id': 'section-banner', 'section_id': 's', 'image_url': url},
            ],
            'brands': [
              {'id': 'brand', 'name_ar': 'Brand'},
            ],
            'home_sections': [
              {'id': 's', 'title_ar': 'Section', 'display_mode': mode},
            ],
          };
        }
        return {
          'ok': true,
          'items': [item('A'), item('B'), item('C')],
        };
      });
      await t.pumpWidget(
        ProviderScope(
          overrides: [dioProvider.overrideWithValue(dio)],
          child: MaterialApp(
            home: StorefrontHomeScreen(repository: StorefrontRepository(dio)),
          ),
        ),
      );
      final banners = find.byType(BannerSlides);
      final banner = banners.first;
      final brands = find.byKey(const ValueKey('group-brand'));
      for (var i = 0; i < 10 && banners.evaluate().isEmpty; i++) {
        await t.pump(const Duration(milliseconds: 50));
      }
      expect(banners, findsNWidgets(2));
      expect(
        find.descendant(
          of: banner,
          matching: find.byType(CircularProgressIndicator),
        ),
        findsOneWidget,
      );
      expect(find.text('Section'), findsOneWidget);
      frame.complete(
        ImageInfo(
          image: (await t.runAsync(
            () => createTestImage(width: 400, height: 100),
          ))!,
        ),
      );
      await t.pumpAndSettle();
      void checkBannerSizes(double width) {
        for (final slide in [banner, banners.last]) {
          final size = t.getSize(slide);
          expect(size.width, width);
          expect(size.height, closeTo(width / 4, 0.01));
          expect(t.widget<BannerSlides>(slide).fit, BoxFit.contain);
        }
        expect(t.getRect(brands).top, closeTo(t.getRect(banner).bottom, 0.01));
      }

      checkBannerSizes(397);
      expect(
        t.getTopLeft(banner).dy,
        t.getTopLeft(find.byType(SingleChildScrollView).first).dy,
      );
      final cards = find.byType(StoreProductCard);
      final a = t.getRect(cards.first);
      final b = t.getRect(cards.at(1));
      expect(a.size, b.size);
      expect(a.top, b.top);
      expect(a.overlaps(b), isFalse);
      expect(a.right, lessThanOrEqualTo(397));
      expect(b.left, greaterThanOrEqualTo(0));
      expect(a.width, greaterThan(190));
      if (mode == 'horizontal') {
        await t.ensureVisible(cards.first);
        await t.drag(cards.first, const Offset(240, 0));
        await t.pumpAndSettle();
        final third = find.ancestor(of: find.text('C'), matching: cards);
        expect(t.getRect(third).left, greaterThanOrEqualTo(0));
        expect(t.getRect(third).right, lessThanOrEqualTo(397));
      }
      await t.binding.setSurfaceSize(const Size(1280, 800));
      await t.pumpAndSettle();
      checkBannerSizes(1280);
      expect(t.takeException(), isNull);
    });
  }

  testWidgets('ordered mixed section and quick add follow saved settings', (
    t,
  ) async {
    final dio = fake((request) {
      if (request.uri.path == '/api/storefront') {
        return {
          'settings': {
            'social_links': {
              '__quick_cart_card_custom': {
                'bg_color': '#123456',
                'icon_color': '#abcdef',
              },
            },
          },
          'home_sections': [
            {
              'id': 's',
              'title_ar': 'Mixed',
              'category_ids': ['c'],
              'brand_ids': ['b'],
              'element_layout': {
                'order': ['branches', 'products', 'brands', 'categories'],
                'modes': {
                  'branches': 'grid',
                  'brands': 'horizontal',
                  'categories': 'marquee',
                },
              },
            },
            {'id': 'sub', 'title_ar': 'Dry', 'parent_section_id': 's'},
          ],
          'brands': [
            {'id': 'b', 'name_ar': 'Brand'},
          ],
          'categories': [
            {'id': 'c', 'name_ar': 'Category'},
          ],
        };
      }
      return {
        'ok': true,
        'items': [item('Cream'), item('Serum')],
      };
    });
    await t.pumpWidget(
      ProviderScope(
        overrides: [dioProvider.overrideWithValue(dio)],
        child: MaterialApp(
          home: StorefrontHomeScreen(repository: StorefrontRepository(dio)),
        ),
      ),
    );
    await t.pumpAndSettle();
    final card = find.ancestor(
      of: find.text('Mixed'),
      matching: find.byType(Card),
    );
    double top(String name) =>
        t.getTopLeft(find.descendant(of: card, matching: find.text(name))).dy;
    expect(top('Dry'), lessThan(top('Cream')));
    expect(top('Cream'), lessThan(top('Brand')));
    expect(top('Brand'), lessThan(top('Category')));
    expect(find.byTooltip('إضافة سريعة'), findsNothing);
    final photo = find.byKey(const ValueKey('product-photo')).first;
    await t.ensureVisible(photo);
    await t.tap(photo);
    await t.pumpAndSettle();
    final button = t.widget<IconButton>(
      find.descendant(of: photo, matching: find.byType(IconButton)),
    );
    expect(button.style!.backgroundColor!.resolve({}), const Color(0xff123456));
    expect(button.style!.foregroundColor!.resolve({}), const Color(0xffabcdef));
    final mouse = await t.createGesture(kind: PointerDeviceKind.mouse);
    await mouse.addPointer(location: Offset.zero);
    addTearDown(mouse.removePointer);
    final second = find.byKey(const ValueKey('product-photo')).at(1);
    await mouse.moveTo(t.getCenter(second));
    await t.pumpAndSettle();
    final quick = find.byTooltip('إضافة سريعة');
    expect(quick, findsOneWidget);
    expect(find.descendant(of: second, matching: quick), findsOneWidget);
    await mouse.moveTo(Offset.zero);
    await t.pumpAndSettle();
    expect(quick, findsNothing);
  });

  testWidgets(
    'navigation, remount and both refresh controls reuse session data',
    (t) async {
      var bundles = 0;
      var listings = 0;
      final pending = Completer<Object>();
      final dio = fake((request) {
        if (request.uri.path == '/api/storefront') {
          bundles++;
          return bundles == 2 ? {} : layout;
        }
        listings++;
        if (listings == 2) return pending.future;
        return {
          'ok': true,
          'items': [item(listings == 1 ? 'Original' : 'Updated')],
        };
      });
      final repository = StorefrontRepository(dio);
      final scope = ProviderContainer(
        overrides: [dioProvider.overrideWithValue(dio)],
      );
      addTearDown(scope.dispose);
      Widget home(int key) => UncontrolledProviderScope(
        container: scope,
        child: MaterialApp(
          home: StorefrontHomeScreen(
            key: ValueKey(key),
            repository: repository,
          ),
        ),
      );
      await t.pumpWidget(home(1));
      await t.pumpAndSettle();
      for (final label in ['عرض الكل', 'Original']) {
        await t.ensureVisible(find.text(label));
        await t.tap(find.text(label));
        await t.pumpAndSettle();
        await t.pageBack();
        await t.pumpAndSettle();
        expect(find.text('Original'), findsOneWidget);
      }
      await t.pumpWidget(home(2));
      expect(find.text('Original'), findsOneWidget);
      await t.pumpAndSettle();
      expect((bundles, listings), (1, 1));
      await t.ensureVisible(find.text('تحديث'));
      await t.pumpAndSettle();
      await t.tap(find.text('تحديث'));
      await t.pump();
      await t.pump(const Duration(milliseconds: 50));
      expect((bundles, listings), (2, 2));
      expect(find.byType(CircularProgressIndicator), findsOneWidget);
      expect(find.text('Original'), findsOneWidget);
      pending.complete({'ok': true, 'items': []});
      await t.pumpAndSettle();
      expect(find.text('Original'), findsOneWidget);
      expect(find.byIcon(Icons.refresh), findsOneWidget);
      final refreshed = t
          .widget<RefreshIndicator>(find.byType(RefreshIndicator))
          .onRefresh();
      await t.pumpAndSettle();
      await refreshed;
      final session = scope.read(storeSessionProvider(repository));
      expect(session.bundleError, isNull);
      expect(session.listingError, isNull);
      expect((bundles, listings), (3, 3));
      expect(session.rows!.single['id'], 'Updated');
      await t.pumpAndSettle();
      expect(find.text('Updated'), findsOneWidget);
    },
  );

  test(
    'parallel pages share one flight, preview early and retain order',
    () async {
      final gate = Completer<void>();
      final started = Completer<void>();
      final pages = <int>[];
      final dio = fake((request) async {
        final page = request.queryParameters['page'] as int;
        pages.add(page);
        if (page == 4) started.complete();
        if (page == 2) await gate.future;
        return {
          'ok': true,
          'total': 200,
          'items': [for (var i = 0; i < 50; i++) item('p$page-$i')],
        };
      });
      final session = StoreSession(StorefrontRepository(dio), dio);
      addTearDown(session.dispose);
      final first = session.ensureRows();
      expect(session.ensureRows(), same(first));
      await started.future;
      expect(session.rows, hasLength(50));
      gate.complete();
      await first;
      expect(pages, [1, 2, 3, 4]);
      expect(session.rows, hasLength(200));
      expect(session.rows![50]['id'], 'p2-0');
    },
  );

  test(
    'failed or incomplete refresh cannot overwrite a valid listing',
    () async {
      var calls = 0;
      final dio = fake((request) {
        calls++;
        if (calls == 2) return {'ok': false};
        if (calls == 3) {
          return {
            'ok': true,
            'total': 2,
            'items': [item('partial')],
          };
        }
        if (calls == 4) return {'ok': true, 'total': 2, 'items': []};
        return {
          'ok': true,
          'items': [item('saved')],
        };
      });
      final session = StoreSession(StorefrontRepository(dio), dio);
      addTearDown(session.dispose);
      await session.ensureRows();
      final saved = session.rows;
      for (var i = 0; i < 2; i++) {
        await session.ensureRows(refresh: true);
        expect(session.listingError, isNotNull);
        expect(session.rows, same(saved));
      }
    },
  );
}
