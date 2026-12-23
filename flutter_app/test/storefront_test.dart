import 'dart:async';
import 'dart:ui' show PointerDeviceKind;

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:ofra_store_app/features/storefront/data/storefront_repository.dart';
import 'package:ofra_store_app/features/products/data/product_model.dart';
import 'package:ofra_store_app/features/products/data/product_suggestions.dart';
import 'package:ofra_store_app/features/storefront/data/store_catalog.dart';
import 'package:ofra_store_app/features/products/presentation/viewmodels/products_viewmodel.dart';
import 'package:ofra_store_app/features/storefront/presentation/screens/storefront_home_screen.dart';

StorefrontRepository fixture(dynamic payload) {
  final dio = Dio();
  dio.interceptors.add(
    InterceptorsWrapper(
      onRequest: (options, handler) {
        expect(options.headers.containsKey('Cache-Control'), isFalse);
        expect(options.uri.path, '/api/storefront');
        handler.resolve(
          Response(requestOptions: options, data: payload, statusCode: 200),
        );
      },
    ),
  );
  return StorefrontRepository(dio);
}

void main() {
  testWidgets('footer mirrors preview columns and explicit service channels', (
    t,
  ) async {
    await t.binding.setSurfaceSize(const Size(397, 509));
    addTearDown(() => t.binding.setSurfaceSize(null));
    final repo = fixture({
      'settings': {
        'store_name_ar': 'Sample',
        'footer_about_ar': 'About',
        'contact_phone': '1234',
        'customer_service_channels': [
          {'type': 'phone', 'label': 'Support', 'value': '4321'},
          {'type': 'phone', 'label': 'Sales', 'value': '1235'},
        ],
        'address_ar': 'عنوان المتجر الطويل الذي يمتد على أكثر من سطر لتجربة التفاف النص دون قصه على الجوال',
        'social_links': {
          'instagram': 'instagram.com/store',
          '__storefront': {'subscribe': 'Updates'},
        },
      },
      'policies': [
        {'title_ar': 'Returns', 'content_ar': 'Policy body'},
        {'title_ar': 'Private', 'show_in_footer': false},
      ],
    });
    await t.pumpWidget(
      ProviderScope(
        child: MaterialApp(home: StorefrontHomeScreen(repository: repo)),
      ),
    );
    await t.pumpAndSettle();
    final footer = find.byKey(const ValueKey('store-footer'));
    final headings = [
      find.descendant(of: footer, matching: find.text('Sample')),
      find.text('السياسات'),
      find.text('خدمة العملاء'),
      find.text('تابعنا'),
    ];
    for (var i = 1; i < headings.length; i++) {
      expect(
        t.getTopLeft(headings[i]).dy,
        greaterThan(t.getTopLeft(headings[i - 1]).dy),
      );
    }
    expect(find.text('هاتف'), findsNothing);
    expect(find.text('الهاتف'), findsNothing);
    expect(
      t.getCenter(find.text('Support')).dy,
      t.getCenter(find.text('Sales')).dy,
    );
    expect(find.text('Private'), findsNothing);
    expect(find.text('Updates'), findsOneWidget);
    expect(find.text('جميع الحقوق محفوظة © Sample'), findsOneWidget);
    await t.binding.setSurfaceSize(const Size(1280, 800));
    await t.pumpAndSettle();
    for (var i = 1; i < headings.length; i++) {
      expect(t.getTopLeft(headings[i]).dy, t.getTopLeft(headings.first).dy);
      expect(
        t.getTopLeft(headings[i]).dx,
        lessThan(t.getTopLeft(headings[i - 1]).dx),
      );
    }
    await t.ensureVisible(find.text('Returns'));
    await t.tap(find.text('Returns'));
    await t.pumpAndSettle();
    expect(find.text('Policy body'), findsOneWidget);
  });

  for (final fails in [false, true]) {
    testWidgets('direct #account before bundle completes (failure: $fails)', (
      t,
    ) async {
      FlutterSecureStorage.setMockInitialValues({});
      await t.binding.setSurfaceSize(const Size(362, 640));
      addTearDown(() => t.binding.setSurfaceSize(null));
      final gate = Completer<void>();
      final dio = Dio();
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (options, handler) async {
            await gate.future;
            handler.resolve(
              Response(
                requestOptions: options,
                data: {
                  'ok': !fails,
                  'settings': {
                    'header_icons': {
                      'back': {'color': '#112233'},
                    },
                  },
                },
              ),
            );
          },
        ),
      );
      await t.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            home: StorefrontHomeScreen(
              openAccount: true,
              repository: StorefrontRepository(dio),
            ),
          ),
        ),
      );
      await t.pump();
      await t.pump(const Duration(milliseconds: 500));
      await t.pump();
      final back = find.byKey(const ValueKey('store-back'));
      final password = find.byKey(const ValueKey('كلمة المرور'));
      expect(t.takeException(), isNull);
      expect(back, findsOneWidget);
      expect(password, findsOneWidget);
      final form = t.element(password);
      gate.complete();
      await t.pumpAndSettle();
      expect(t.element(password), same(form));
      if (!fails) {
        expect(
          (t.widget<IconButton>(back).icon as Icon).color,
          const Color(0xff112233),
        );
      }
      await t.tap(back);
      await t.pumpAndSettle();
      expect(
        find.text(fails ? 'إعادة المحاولة' : 'OFRA STORE'),
        findsOneWidget,
      );
      expect(t.takeException(), isNull);
    });
  }

  testWidgets('refresh keeps content on error and accepts settings alone', (
    t,
  ) async {
    final payload = <String, dynamic>{
      'settings': {'store_name_ar': 'Original'},
    };
    await t.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          home: StorefrontHomeScreen(repository: fixture(payload)),
        ),
      ),
    );
    await t.pumpAndSettle();
    expect(find.text('Original'), findsWidgets);
    payload['ok'] = false;
    await t.tap(find.byIcon(Icons.refresh).first);
    await t.pumpAndSettle();
    expect(find.text('Original'), findsWidgets);
    payload['ok'] = true;
    payload['settings'] = {'store_name_ar': 'Updated'};
    await t.tap(find.byIcon(Icons.refresh).first);
    await t.pumpAndSettle();
    expect(find.text('Updated'), findsWidgets);
    expect(find.text('Original'), findsNothing);
  });

  test('normalizes alternate layout keys and section links without losing false flags', () async {
    final result = await fixture({
      'settings': {
        'social_links': {
          '__storefront': {
            'brands': {
              'slide_mode': 'auto',
              'slide_direction': 'ltr',
              'is_visible': false,
              'title': 'Brands',
            },
          },
        },
      },
      'home_sections': [
        {'id': 's', 'title': 'Offers', 'display_mode': 'marquee_rtl'},
      ],
      'section_items': [
        {'section_id': 's', 'item_type': 'product', 'item_id': 'p'},
      ],
    }).loadBundle();
    final prefs = result.settings['social_links']['__storefront'];
    expect(prefs['brand_visible'], false);
    expect(prefs['brand_mode'], 'marquee');
    expect(prefs['brand_direction'], 'ltr');
    expect(result.sections.single['product_ids'], ['p']);
    expect(result.sections.single['title_ar'], 'Offers');
  });

  test('Normalize WhatsApp phone numbers and preserve message text', () {
    expect(whatsappLink('00 967-700 123'), 'https://wa.me/967700123');
    expect(whatsappLink('wa.me/+967700123'), 'https://wa.me/967700123');
    expect(
      whatsappLink(
        'https://api.whatsapp.com/send?phone=967700123&text=Order42',
      ),
      'https://wa.me/967700123?text=Order42',
    );
    expect(whatsappLink('invalid'), isNull);
  });

  testWidgets(
    'Only roots on home, child labels and working cart actions on collection pages',
    (t) async {
      final repository = fixture({
        'settings': {
          'contact_whatsapp': '967700000000',
          'customer_service_channels': [
            {
              'type': 'whatsapp',
              'value': 'wa.me/+967700000000',
              'label': 'Complaints',
            },
            {'type': 'phone', 'value': '1234', 'label': 'Call us'},
          ],
          'social_links': {
            'facebook': 'https://facebook.com/shop',
            'instagram': {'url': 'instagram.com/shop'},
            'youtube': 'https://youtube.com/@shop',
            'x': 'https://x.com/shop',
            'tiktok': 'https://tiktok.com/@shop',
            'snapchat': 'https://snapchat.com/add/shop',
            '__storefront': {
              'brand_heading': 'Our brands',
              'category_mode': 'grid',
            },
          },
        },
        'brands': [
          {'id': 'b', 'name_ar': 'Brand B'},
          {'id': 'hidden', 'name_ar': 'Hidden', 'is_active': false},
        ],
        'categories': [
          {'id': 'r', 'name_ar': 'Root'},
          {'id': 42, 'name_ar': 'Shop', 'parent_id': 'r'},
          {'id': 'c', 'name_ar': 'Child', 'parent_id': 'r'},
          {'id': 'empty', 'name_ar': 'Empty', 'parent_id': 'R'},
          {'id': 'l', 'name_ar': 'Leaf', 'parent_id': 'c'},
        ],
      });
      var checkouts = 0;
      var pages = 0;
      var enrichments = 0;
      final dio = Dio();
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (request, handler) {
            if (request.path.endsWith('/rest/v1/products')) {
              enrichments++;
              expect(request.queryParameters['id'], 'in.(p)');
              expect(request.queryParameters['is_active'], 'not.is.false');
              handler.resolve(
                Response(
                  requestOptions: request,
                  data: [
                    {
                      'id': 'p',
                      'category_id': null,
                      'brand_id': 'b',
                      'home_section_ids': [],
                    },
                  ],
                ),
              );
              return;
            }
            final page = request.queryParameters['page'] as int;
            pages++;
            expect(page, lessThanOrEqualTo(3));
            handler.resolve(
              Response(
                requestOptions: request,
                data: {
                  'ok': true,
                  // Overlap on page two, then repeat it with a stale total.
                  'total': 5,
                  'page': page,
                  'items': [
                    {
                      'id': 'other',
                      'name_ar': 'Soap',
                      'category_id': '42',
                      'stock_quantity': 2,
                      'tags': [],
                      'home_section_ids': [],
                    },
                    if (page > 1)
                      {
                        'id': 'p',
                        'is_active': null,
                        'category_id': 'l',
                        'name_ar': 'Perfume',
                        'base_price': 1000,
                        'stock_quantity': 2,
                        'tags': [],
                      },
                  ],
                },
              ),
            );
          },
        ),
      );
      await t.pumpWidget(
        ProviderScope(
          overrides: [dioProvider.overrideWithValue(dio)],
          child: MaterialApp(
            home: StorefrontHomeScreen(
              repository: repository,
              onOpenCart: () {
                checkouts++;
              },
            ),
          ),
        ),
      );
      await t.pumpAndSettle();
      expect(find.text('Our brands'), findsOneWidget);
      expect(find.text('Hidden'), findsNothing);
      expect(find.text('Child'), findsNothing);
      Future<void> open(String name) async {
        await t.ensureVisible(find.text(name));
        await t.tap(find.text(name));
        await t.pumpAndSettle();
      }

      await t.ensureVisible(find.text('تابعنا'));
      await t.pumpAndSettle();
      expect(find.byType(SvgPicture), findsNWidgets(7));
      expect(
        t.getCenter(find.text('Complaints')).dy,
        closeTo(t.getCenter(find.byType(SvgPicture).first).dy, 1),
      );
      expect(
        t.getCenter(find.text('Call us')).dy,
        greaterThan(t.getCenter(find.text('Complaints')).dy),
      );
      for (final name in [
        'Facebook',
        'Instagram',
        'TikTok',
        'Snapchat',
        'YouTube',
        'X',
      ]) {
        expect(find.byTooltip(name), findsOneWidget);
        expect(
          t.getCenter(find.byTooltip(name)).dy,
          t.getCenter(find.byTooltip('Facebook')).dy,
        );
        expect(find.text(name), findsNothing);
      }
      await open('Root');
      expect(find.text('Perfume'), findsOneWidget);
      expect(pages, 3);
      expect(enrichments, 1);
      expect(find.text('Leaf'), findsNothing);
      await open('Child');
      expect(find.text('Perfume'), findsOneWidget);
      expect(find.text('Soap'), findsNothing);
      await open('Leaf');
      expect(find.text('Perfume'), findsOneWidget);
      await open('Shop');
      expect(find.text('Soap'), findsOneWidget);
      expect(find.text('Perfume'), findsNothing);
      await open('Empty');
      expect(find.text('لا توجد منتجات متاحة حالياً'), findsOneWidget);
      expect(find.text('Soap'), findsNothing);
      await t.pageBack();
      await t.pumpAndSettle();
      await open('Brand B');
      final photo = find.byKey(const ValueKey('product-photo')).first;
      await t.ensureVisible(photo);
      await t.tap(photo);
      await t.pumpAndSettle();
      await t.tap(find.byTooltip('إضافة سريعة'));
      await t.pumpAndSettle();
      final container = ProviderScope.containerOf(
        t.element(find.text('Perfume')),
        listen: false,
      );
      expect(container.read(cartProvider).single.quantity, 1);
      await t.pump(const Duration(seconds: 3));
      await t.pumpAndSettle();
      await open('اشترِ الآن');
      expect(checkouts, 1);
      expect(container.read(cartProvider).single.quantity, 2);
    },
  );

  testWidgets('menu restores category tree and section branch navigation', (
    t,
  ) async {
    final repository = fixture({
      'settings': {
        'store_name_ar': 'متجر تجريبي',
        'address_ar': 'عنوان المتجر',
        'store_description_ar': 'وصف المتجر',
        'customer_service_channels': [
          {'type': 'phone', 'value': '1234', 'label': 'خدمة الهاتف'},
        ],
      },
      'policies': [
        {'id': 'returns', 'title_ar': 'سياسة الإرجاع', 'content_ar': 'المحتوى'},
      ],
      'home_sections': [
        {'id': 'offers', 'title_ar': 'العروض', 'sort_order': 20},
        {'id': 'care', 'title_ar': 'العناية', 'sort_order': 10},
        {
          'id': 'dry-care',
          'title_ar': 'جافة',
          'parent_section_id': 'care',
          'filter_rule': 'by_tag',
          'tag_slug': 'dry',
        },
        {
          'id': 'oily-care',
          'title_ar': 'دهنية',
          'parent_section_id': 'care',
          'filter_rule': 'by_tag',
          'tag_slug': 'oily',
        },
      ],
      'categories': [
        {'id': 'root-later', 'name_ar': 'الرئيسية الثانية', 'sort_order': 20},
        {'id': 'root-first', 'name_ar': 'الرئيسية الأولى', 'sort_order': 10},
        {'id': 'middle', 'name_ar': 'الفئة الفرعية', 'parent_id': 'root-first'},
        {
          'id': 'leaf',
          'name_ar': 'الفئة المتفرعة',
          'parent_category_id': 'middle',
        },
      ],
    });
    final listingDio = Dio();
    listingDio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (request, handler) {
          expect(request.path, endsWith('/api/products'));
          handler.resolve(
            Response(
              requestOptions: request,
              data: {
                'ok': true,
                'total': 2,
                'items': [
                  {
                    'id': 'dry-product',
                    'name_ar': 'منتج جاف',
                    'stock_quantity': 2,
                    'home_section_ids': ['dry-care'],
                    'category_id': 'leaf',
                    'tags': ['dry'],
                  },
                  {
                    'id': 'oily-product',
                    'name_ar': 'منتج دهني',
                    'stock_quantity': 2,
                    'home_section_ids': ['oily-care'],
                    'category_id': 'leaf',
                    'tags': ['oily'],
                  },
                ],
              },
            ),
          );
        },
      ),
    );
    await t.pumpWidget(
      ProviderScope(
        overrides: [dioProvider.overrideWithValue(listingDio)],
        child: MaterialApp(home: StorefrontHomeScreen(repository: repository)),
      ),
    );
    await t.pumpAndSettle();

    await t.tap(find.byKey(const ValueKey('store-menu')));
    await t.pumpAndSettle();
    final categoryEntry = find.byKey(const ValueKey('store-menu-categories'));
    final aboutEntry = find.byKey(const ValueKey('store-menu-about'));
    final contactEntry = find.byKey(const ValueKey('store-menu-contact'));
    final sectionFirst = find.byKey(const ValueKey('store-menu-section-care'));
    final sectionSecond = find.byKey(
      const ValueKey('store-menu-section-offers'),
    );
    expect(categoryEntry, findsOneWidget);
    expect(sectionFirst, findsOneWidget);
    expect(sectionSecond, findsOneWidget);
    expect(
      t.getTopLeft(sectionFirst).dy,
      lessThan(t.getTopLeft(sectionSecond).dy),
    );
    expect(
      find.byKey(const ValueKey('store-menu-section-dry-care')),
      findsNothing,
    );

    await t.tap(sectionFirst);
    await t.pumpAndSettle();
    expect(find.text('العناية'), findsOneWidget);
    final dry = find.widgetWithText(ChoiceChip, 'جافة');
    final oily = find.widgetWithText(ChoiceChip, 'دهنية');
    expect(dry, findsOneWidget);
    expect(oily, findsOneWidget);
    await t.tap(dry);
    await t.pumpAndSettle();
    expect(find.text('منتج جاف'), findsOneWidget);
    expect(find.text('منتج دهني'), findsNothing);

    await t.pageBack();
    await t.pumpAndSettle();
    await t.tap(find.byKey(const ValueKey('store-menu')));
    await t.pumpAndSettle();
    await t.tap(categoryEntry);
    await t.pumpAndSettle();
    final categories = find.byType(BottomSheet);
    expect(
      find.descendant(of: categories, matching: find.text('الرئيسية الأولى')),
      findsOneWidget,
    );
    expect(
      find.descendant(of: categories, matching: find.text('الرئيسية الثانية')),
      findsOneWidget,
    );
    expect(
      find.descendant(of: categories, matching: find.text('الفئة الفرعية')),
      findsNothing,
    );
    await t.tap(find.byKey(const ValueKey('store-menu-category-root-first')));
    await t.pumpAndSettle();
    expect(
      find.descendant(of: categories, matching: find.text('الفئة الفرعية')),
      findsOneWidget,
    );
    await t.tap(find.byKey(const ValueKey('store-menu-back')));
    await t.pumpAndSettle();
    expect(
      find.descendant(of: categories, matching: find.text('الرئيسية الأولى')),
      findsOneWidget,
    );
    expect(
      find.descendant(of: categories, matching: find.text('الفئة الفرعية')),
      findsNothing,
    );

    await t.tap(find.byKey(const ValueKey('store-menu-category-root-first')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const ValueKey('store-menu-category-middle')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const ValueKey('store-menu-category-leaf')));
    await t.pumpAndSettle();
    expect(find.text('منتج جاف'), findsOneWidget);
    expect(find.text('منتج دهني'), findsOneWidget);
    expect(find.byType(BottomSheet), findsNothing);

    await t.pageBack();
    await t.pumpAndSettle();
    await t.tap(find.byKey(const ValueKey('store-menu')));
    await t.pumpAndSettle();
    await t.tap(aboutEntry);
    await t.pumpAndSettle();
    final aboutPage = find.byType(BottomSheet);
    expect(
      find.descendant(of: aboutPage, matching: find.text('متجر تجريبي')),
      findsOneWidget,
    );
    expect(
      find.descendant(of: aboutPage, matching: find.text('عنوان المتجر')),
      findsOneWidget,
    );
    expect(
      find.descendant(of: aboutPage, matching: find.text('وصف المتجر')),
      findsOneWidget,
    );
    expect(
      find.descendant(of: aboutPage, matching: find.text('سياسة الإرجاع')),
      findsOneWidget,
    );
    await t.tap(find.byKey(const ValueKey('store-menu-back')));
    await t.pumpAndSettle();
    await t.tap(contactEntry);
    await t.pumpAndSettle();
    final contactPage = find.byType(BottomSheet);
    expect(
      find.descendant(of: contactPage, matching: find.text('خدمة الهاتف')),
      findsOneWidget,
    );
  });

  testWidgets(
    'Skin pills switch the products directly below them without reloading',
    (t) async {
      const titles = ['عادية', 'دهنية', 'جافة', 'حساسة', 'مختلطة'];
      final repository = fixture({
        'home_sections': [
          {'id': 'skin', 'title_ar': 'العناية', 'filter_rule': 'by_branch'},
          for (var i = 0; i < titles.length; i++)
            {
              'id': 's$i',
              'title_ar': titles[i],
              'parent_id': 'skin',
              'filter_rule': 'by_tag',
              'tag_slug': i == 0 ? 'جافة' : titles[i],
              if (i == 1) 'slug': 'oily-skin',
            },
        ],
      });
      final products = [
        {
          'home_section_ids': [' S0 '],
        },
        {
          'categories': [
            {'id': 'legacy', 'slug': ' OILY_skin '},
          ],
        },
        {
          'tags': [
            {'name_ar': 'جَافَّة'},
          ],
        },
        {'subcategory_id': 'S3', 'category_id': 'skin'},
        {'parent_id': 's4'},
      ];
      var calls = 0;
      final dio = Dio();
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (request, handler) {
            calls++;
            handler.resolve(
              Response(
                requestOptions: request,
                data: {
                  'ok': true,
                  'total': products.length,
                  'items': [
                    for (var i = 0; i < products.length; i++)
                      {
                        'id': 'p$i',
                        'name_ar': 'Product $i',
                        'stock_quantity': 2,
                        'tags': [],
                        'home_section_ids': [],
                        ...products[i],
                      },
                  ],
                },
              ),
            );
          },
        ),
      );
      await t.pumpWidget(
        ProviderScope(
          overrides: [dioProvider.overrideWithValue(dio)],
          child: MaterialApp(
            home: StorefrontHomeScreen(repository: repository),
          ),
        ),
      );
      await t.pumpAndSettle();
      Future<void> switchTo(int index) async {
        final pill = find.widgetWithText(ChoiceChip, titles[index]);
        await t.ensureVisible(pill);
        await t.tap(pill);
        await t.pump();
        expect(t.widget<ChoiceChip>(pill).selected, isTrue);
        final item = find.text('Product $index');
        expect(item, findsOneWidget);
        expect(t.getTopLeft(item).dy, greaterThan(t.getBottomLeft(pill).dy));
        for (var i = 0; i < titles.length; i++) {
          if (i != index) expect(find.text('Product $i'), findsNothing);
        }
        expect(find.textContaining('لا توجد منتجات'), findsNothing);
        await t.pumpAndSettle();
      }

      for (final i in [0, 1, 2, 3, 4, 0]) {
        await switchTo(i);
      }
      await t.ensureVisible(find.text('عرض الكل'));
      await t.pumpAndSettle();
      await t.tap(find.text('عرض الكل'));
      await t.pumpAndSettle();
      expect(find.byType(AppBar), findsOneWidget);
      await switchTo(2);
      await switchTo(1);
      await t.pageBack();
      await t.pumpAndSettle();
      await t.tap(find.byKey(const ValueKey('store-menu')));
      await t.pumpAndSettle();
      final menu = find.byType(BottomSheet);
      for (final title in titles) {
        expect(
          find.descendant(of: menu, matching: find.text(title)),
          findsNothing,
        );
      }
      await t.tap(find.descendant(of: menu, matching: find.text('العناية')));
      await t.pumpAndSettle();
      expect(
        t.widget<ChoiceChip>(find.widgetWithText(ChoiceChip, 'الكل')).selected,
        isTrue,
      );
      expect(find.text('Product 0'), findsOneWidget);
      expect(find.text('Product 1'), findsOneWidget);
      await switchTo(2);
      await switchTo(1);
      expect(calls, 1);
    },
  );

  test('search normalizes Arabic, matches anywhere and includes all active matches', () {
    final index = ProductIndex();
    final rows = <StoreRow>[
      {'id': 'a', 'name_ar': 'عِطر الورد'},
      {'id': 'b', 'name_ar': 'زيت عطر'},
      {
        'id': 'c',
        'tags': [
          {'name_ar': 'عطري'},
        ],
      },
      {'id': 'd', 'description_ar': '<p>برائحة العطر</p>'},
      {'id': 'e', 'brand_id': 'b1'},
      {'id': 'f', 'name_ar': 'عطر', 'is_active': false},
    ];
    final brands = <StoreRow>[
      {'id': 'b1', 'name_ar': 'دار العطر', 'name_en': 'Perfume House'},
    ];
    expect(index.search(rows, brands, 'عطر').map(rowId), [
      'a',
      'b',
      'c',
      'd',
      'e',
    ]);
    expect(index.search(rows, brands, 'FUME').map(rowId), ['e']);
    expect(index.search(rows, brands, '  '), isEmpty);
  });

  test(
    'suggestions vary by product, exclude duplicates and unavailable items',
    () {
      final items = [
        for (var i = 0; i < 24; i++)
          ProductModel.fromJson({
            'id': 'p$i',
            'name_ar': 'Product $i',
            'stock_quantity': i == 0 ? 0 : 5,
          }),
      ];
      List<String> related(String id) => productSuggestions<ProductModel>(
        id,
        [...items, ...items],
        idOf: (p) => p.id,
        toProduct: (p) => p,
        relevance: (p) => p.id == 'p5' ? 1 : 0,
      ).map((p) => p.id).toList();
      final first = related('p1');
      expect(first, related('p1'));
      expect(first.first, 'p5');
      expect(first.toSet(), hasLength(6));
      expect(first, isNot(contains('p0')));
      expect(first, isNot(contains('p1')));
      expect(first.toSet(), isNot(equals(related('p2').toSet())));
    },
  );

  test('product similarity considers description, tags and usage', () {
    final index = ProductIndex();
    final current = <String, dynamic>{
      'name_ar': 'Rose moisturizer',
      'description_ar': '<p>Daily cream for sensitive skin</p>',
      'tags': ['dry-skin'],
      'usage_ar': 'Apply to face at night',
      'brand_id': 'brand-a',
      'category_id': 'category-a',
    };
    final related = <String, dynamic>{
      'name_ar': 'Night face cream',
      'description_ar': 'For sensitive skin',
      'tags': ['dry-skin'],
      'usage_ar': 'Apply every night',
      'brand_id': 'brand-b',
      'category_id': 'category-b',
    };
    final sameBrand = <String, dynamic>{
      'name_ar': 'Silk scarf',
      'description_ar': 'Woven fabric accessory',
      'tags': ['clothing'],
      'usage_ar': 'Wear with formal clothes',
      'brand_id': 'brand-a',
      'category_id': 'category-c',
    };

    expect(
      index.similarity(current, related),
      greaterThan(index.similarity(current, sameBrand)),
    );
  });

  testWidgets(
    'mobile search shows live results without submitting or reloading',
    (t) async {
      await t.binding.setSurfaceSize(const Size(375, 700));
      addTearDown(() => t.binding.setSurfaceSize(null));
      final repository = fixture({
        'settings': {
          'search_box': {'bg_color': '#123456', 'text_color': '#abcdef'},
          'header_icons': {
            'search': {'color': '#fedcba', 'bg_color': '#654321'},
          },
        },
        'brands': [
          {'id': 'brand', 'name_ar': 'Lumina'},
        ],
      });
      var calls = 0;
      final dio = Dio();
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (req, handler) {
            calls++;
            handler.resolve(
              Response(
                requestOptions: req,
                data: {
                  'ok': true,
                  'total': 2,
                  'items': [
                    {
                      'id': 'a',
                      'name_ar': 'Rose Oil',
                      'tags': ['morning'],
                      'home_section_ids': [],
                      'stock_quantity': 3,
                    },
                    {
                      'id': 'b',
                      'name_ar': 'Mist',
                      'brand_id': 'brand',
                      'description_ar': 'night cream',
                      'tags': [],
                      'home_section_ids': [],
                      'stock_quantity': 2,
                    },
                  ],
                },
              ),
            );
          },
        ),
      );
      await t.pumpWidget(
        ProviderScope(
          overrides: [dioProvider.overrideWithValue(dio)],
          child: MaterialApp(
            home: StorefrontHomeScreen(repository: repository),
          ),
        ),
      );
      await t.pumpAndSettle();
      await t.tap(find.byKey(const ValueKey('store-search')));
      await t.pumpAndSettle();
      final field = find.byKey(const ValueKey('store-search-field'));
      final input = t.widget<TextField>(field);
      expect(t.getTopLeft(field).dy, lessThan(80));
      expect(input.style?.color, const Color(0xffabcdef));
      expect(input.decoration?.fillColor, const Color(0xff123456));
      final searchIcon = t.widget<IconButton>(
        find.descendant(
          of: field,
          matching: find.byKey(const ValueKey('store-search')),
        ),
      );
      expect((searchIcon.icon as Icon).color, const Color(0xfffedcba));
      expect(
        searchIcon.style!.backgroundColor!.resolve({}),
        const Color(0xff654321),
      );
      for (final query in ['oil', 'morning', 'night', 'lumi', 'absent']) {
        await t.enterText(field, query);
        await t.pumpAndSettle();
        expect(
          find.text('Rose Oil'),
          ['oil', 'morning'].contains(query) ? findsOneWidget : findsNothing,
        );
        expect(
          find.text('Mist'),
          ['night', 'lumi'].contains(query) ? findsOneWidget : findsNothing,
        );
      }
      expect(find.text('لا توجد نتائج'), findsOneWidget);
      expect(calls, 1);
      await t.pumpWidget(const SizedBox());
    },
  );

  testWidgets(
    'menu shows root sections and section filters isolate subcategory products',
    (t) async {
      final repository = fixture({
        'home_sections': [
          {'id': 'main', 'title_ar': 'العناية', 'filter_rule': 'by_branch'},
          {
            'id': 'dry',
            'title_ar': 'الجافة',
            'parent_section_id': 'main',
            'filter_rule': 'by_tag',
            'tag_slug': 'dry',
          },
        ],
      });
      final dio = Dio();
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (request, handler) {
            handler.resolve(
              Response(
                requestOptions: request,
                data: {
                  'ok': true,
                  'total': 2,
                  'items': [
                    {
                      'id': 'all-product',
                      'name_ar': 'مرطب عام',
                      'stock_quantity': 2,
                      'home_section_ids': ['main'],
                      'tags': [],
                    },
                    {
                      'id': 'dry-product',
                      'name_ar': 'مرطب للبشرة الجافة',
                      'stock_quantity': 2,
                      'home_section_ids': ['dry'],
                      'tags': ['dry'],
                    },
                  ],
                },
              ),
            );
          },
        ),
      );
      await t.pumpWidget(
        ProviderScope(
          overrides: [dioProvider.overrideWithValue(dio)],
          child: MaterialApp(
            home: StorefrontHomeScreen(repository: repository),
          ),
        ),
      );
      await t.pumpAndSettle();
      await t.tap(find.byKey(const ValueKey('store-menu')));
      await t.pumpAndSettle();

      final menu = find.byType(BottomSheet);
      expect(
        find.descendant(of: menu, matching: find.text('العناية')),
        findsOneWidget,
      );
      expect(
        find.descendant(of: menu, matching: find.text('الجافة')),
        findsNothing,
      );
      await t.tap(find.descendant(of: menu, matching: find.text('العناية')));
      await t.pumpAndSettle();

      expect(find.text('مرطب عام'), findsOneWidget);
      expect(find.text('مرطب للبشرة الجافة'), findsOneWidget);
      await t.tap(find.widgetWithText(ChoiceChip, 'الجافة'));
      await t.pumpAndSettle();
      expect(find.text('مرطب عام'), findsNothing);
      expect(find.text('مرطب للبشرة الجافة'), findsOneWidget);

      await t.tap(find.widgetWithText(ChoiceChip, 'الكل'));
      await t.pumpAndSettle();
      expect(find.text('مرطب عام'), findsOneWidget);
      expect(find.text('مرطب للبشرة الجافة'), findsOneWidget);
    },
  );

  test('API errors propagate', () async {
    await expectLater(
      fixture({'ok': false, 'error': 'failure'}).loadBundle(),
      throwsStateError,
    );
  });
  testWidgets(
    'Pinned announcement, responsive controls and section placement',
    (t) async {
      addTearDown(() => t.binding.setSurfaceSize(null));
      final repository = fixture({
        'settings': {
          'announcement_items': ['A', 'B'],
          'announcement_display_mode': 'drop',
          'announcement_interval_sec': 2,
        },
        'banners': [
          {
            'id': 'a',
            'title_ar': 'global',
            'mobile_image_url': 'https://example.org/mobile.png',
            'desktop_image_url': 'https://example.org/desktop.png',
          },
          {'id': 'b', 'title_ar': 'local', 'section_id': 'sec'},
        ],
        'brands': [
          {'name_ar': 'brand'},
        ],
        'categories': [
          {'name_ar': 'category'},
        ],
        'home_sections': [
          {'id': 'sec', 'title_ar': 'section'},
        ],
      });
      final products = Dio();
      products.interceptors.add(
        InterceptorsWrapper(
          onRequest: (request, handler) {
            handler.resolve(
              Response(
                requestOptions: request,
                data: {'ok': true, 'items': [], 'total': 0},
              ),
            );
          },
        ),
      );
      await t.pumpWidget(
        ProviderScope(
          overrides: [dioProvider.overrideWithValue(products)],
          child: MaterialApp(
            home: StorefrontHomeScreen(repository: repository),
          ),
        ),
      );
      await t.pumpAndSettle();
      for (final width in [320, 362, 375, 619, 620, 1366, 362]) {
        await t.binding.setSurfaceSize(Size(width.toDouble(), 640));
        await t.pump();
        expect(t.takeException(), isNull);
        expect(find.byType(IconButton), findsNWidgets(width < 620 ? 8 : 7));
        final hero = t.widget<BannerSlides>(find.byType(BannerSlides));
        expect(hero.fit, BoxFit.contain);
        expect(
          hero.urls.single,
          endsWith(width < 700 ? 'mobile.png' : 'desktop.png'),
        );
        final bar = find.byKey(const ValueKey('mobile-store-bar'));
        expect(bar, width < 620 ? findsOneWidget : findsNothing);
        if (width < 620) {
          Offset position(String id) =>
              t.getCenter(find.byKey(ValueKey('store-$id')));
          final center = t.getCenter(find.text('OFRA STORE'));
          for (final id in ['menu', 'search', 'currency', 'language']) {
            expect(position(id).dy, closeTo(center.dy, 1));
            expect(
              position(id).dx,
              ['menu', 'search'].contains(id)
                  ? greaterThan(center.dx)
                  : lessThan(center.dx),
            );
          }
          expect(position('menu').dx, greaterThan(position('search').dx));
          expect(position('currency').dx, greaterThan(position('language').dx));
          final xs = [
            'home',
            'back',
            'cart',
            'account',
          ].map((id) => position(id).dx).toList();
          expect(
            xs,
            orderedEquals(xs.toList()..sort((a, b) => b.compareTo(a))),
          );
          for (final id in ['home', 'back', 'cart', 'account']) {
            expect(position(id).dy, greaterThan(580));
          }
        }
        expect(t.getCenter(find.text('OFRA STORE')).dx, closeTo(width / 2, 1));
        expect(
          t.getTopLeft(find.text('A')).dy,
          lessThan(t.getTopLeft(find.text('OFRA STORE')).dy),
        );
        expect(
          find.descendant(of: find.byType(Card), matching: find.text('local')),
          findsOneWidget,
        );
        expect(
          find.descendant(of: find.byType(Card), matching: find.text('global')),
          findsNothing,
        );
      }
      final y = t.getTopLeft(find.text('OFRA STORE')).dy;
      await t.drag(
        find.byType(SingleChildScrollView).first,
        const Offset(0, -300),
      );
      await t.pump(const Duration(seconds: 2));
      await t.pump(const Duration(milliseconds: 400));
      expect(find.text('B'), findsOneWidget);
      expect(t.getTopLeft(find.text('OFRA STORE')).dy, y);
    },
  );
  testWidgets(
    'Mobile controls retain their settings and navigate from both bars',
    (t) async {
      FlutterSecureStorage.setMockInitialValues({});
      addTearDown(() => t.binding.setSurfaceSize(null));
      await t.binding.setSurfaceSize(const Size(362, 640));
      final repository = fixture({
        'settings': {
          'header_icons': {
            'back': {'color': '#112233', 'bg_color': '#ffeecc'},
            'home': {'color': '#123456', 'bg_color': '#abcdef'},
            'search': {'color': '#654321', 'bg_color': '#fedcba'},
          },
        },
        'banners': [],
        'categories': [],
        'brands': [],
        'sections': [],
      });
      await t.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            home: StorefrontHomeScreen(repository: repository),
          ),
        ),
      );
      await t.pumpAndSettle();
      final back = find.byKey(const ValueKey('store-back'));
      final home = find.byKey(const ValueKey('store-home'));
      final search = find.byKey(const ValueKey('store-search'));
      for (final (finder, icon, fg, bg) in [
        (home, Icons.home_outlined, 0xff123456, 0xffabcdef),
        (search, Icons.search, 0xff654321, 0xfffedcba),
      ]) {
        final control = t.widget<IconButton>(finder);
        expect((control.icon as Icon).icon, icon);
        expect((control.icon as Icon).color, Color(fg));
        expect(control.style!.backgroundColor!.resolve({}), Color(bg));
      }
      await t.tap(search);
      await t.pumpAndSettle();
      expect(find.byKey(const ValueKey('store-search-field')), findsOneWidget);
      await t.tap(find.byTooltip('إغلاق'));
      await t.pumpAndSettle();
      final button = t.widget<IconButton>(back);
      expect((button.icon as Icon).color, const Color(0xff112233));
      expect(
        button.style!.backgroundColor!.resolve({}),
        const Color(0xffffeecc),
      );
      await t.tap(find.byKey(const ValueKey('store-account')));
      await t.pumpAndSettle();
      expect(find.byKey(const ValueKey('كلمة المرور')), findsOneWidget);
      expect(find.text('OFRA STORE'), findsNothing);
      await t.tap(back);
      await t.pumpAndSettle();
      expect(find.text('OFRA STORE'), findsOneWidget);
      await t.tap(find.byKey(const ValueKey('store-account')));
      await t.pumpAndSettle();
      await t.tap(home);
      await t.pumpAndSettle();
      expect(find.text('OFRA STORE'), findsOneWidget);
      await t.tap(back);
      await t.pumpAndSettle();
      expect(find.text('أنت في الصفحة الرئيسية'), findsOneWidget);
      expect(t.takeException(), isNull);
    },
  );
  testWidgets('General banner sizes to portrait and landscape slides', (
    t,
  ) async {
    final urls = [
      'https://example.invalid/tall',
      'https://example.invalid/wide',
    ];
    for (final url in urls) {
      final key = NetworkImage(url);
      final frame = (await t.runAsync(
        () =>
            createTestImage(width: 200, height: url == urls.first ? 250 : 100),
      ))!;
      imageCache.putIfAbsent(
        key,
        () =>
            OneFrameImageStreamCompleter(Future.value(ImageInfo(image: frame))),
      );
      addTearDown(() => imageCache.evict(key));
    }
    await t.pumpWidget(
      MaterialApp(
        home: MediaQuery(
          data: const MediaQueryData(size: Size(397, 509)),
          child: Align(
            child: SizedBox(
              width: 397,
              child: BannerSlides(
                urls: urls,
                swipe: true,
                fit: BoxFit.contain,
                interval: const Duration(seconds: 30),
              ),
            ),
          ),
        ),
      ),
    );
    await t.pumpAndSettle();
    final view = find.byType(PageView);
    expect(t.getSize(view).height, closeTo(397 * 250 / 200, 0.1));
    await t.drag(view, const Offset(-300, 0));
    await t.pumpAndSettle();
    expect(t.getSize(view).height, closeTo(198.5, 0.1));
    await t.pumpWidget(const SizedBox());
  });
  testWidgets('Automatic and swipe banners advance and dispose timers', (
    t,
  ) async {
    // Keep the swipe test independent of network errors and retry delays.
    for (final name in ['a', 'b']) {
      final key = NetworkImage('https://example.invalid/$name');
      final image = (await t.runAsync(() => createTestImage()))!;
      imageCache.putIfAbsent(
        key,
        () =>
            OneFrameImageStreamCompleter(Future.value(ImageInfo(image: image))),
      );
      addTearDown(() => imageCache.evict(key));
    }
    for (final swipe in [false, true]) {
      await t.pumpWidget(
        MaterialApp(
          home: BannerSlides(
            key: ValueKey(swipe),
            urls: const [
              'https://example.invalid/a',
              'https://example.invalid/b',
            ],
            interval: const Duration(seconds: 2),
            swipe: swipe,
          ),
        ),
      );
      String url() =>
          (t.widget<Image>(find.byType(Image).first).image as NetworkImage).url;
      expect(url(), endsWith('/a'));
      await t.pump(const Duration(seconds: 2));
      await t.pump();
      await t.pump(const Duration(milliseconds: 400));
      expect(url(), endsWith('/b'));
      if (swipe) {
        await t.drag(find.byType(PageView), const Offset(-600, 0));
        await t.pumpAndSettle();
        expect(url(), endsWith('/a'));
        await t.drag(
          find.byType(PageView),
          const Offset(600, 0),
          kind: PointerDeviceKind.mouse,
        );
        await t.pumpAndSettle();
        expect(url(), endsWith('/b'));
      }
    }
  });
  for (final mode in ['rotate', 'marquee_ltr', 'marquee_rtl']) {
    testWidgets(mode, (t) async {
      await t.pumpWidget(
        MaterialApp(
          home: AnnouncementStrip(
            messages: const ['one', 'two'],
            mode: mode,
            duration: const Duration(seconds: 1),
            style: const TextStyle(fontSize: 14),
          ),
        ),
      );
      await t.pump(const Duration(seconds: 1));
      if (mode == 'rotate') {
        expect(find.text('two'), findsOneWidget);
      } else {
        final message = find.textContaining('one').first;
        final start = t.getTopLeft(message).dx;
        await t.pump(const Duration(milliseconds: 500));
        final delta = t.getTopLeft(message).dx - start;
        expect(delta, mode == 'marquee_ltr' ? greaterThan(0) : lessThan(0));
        expect(delta.abs(), closeTo(t.getSize(message).width / 4 + 8, 1));
      }
      expect(t.takeException(), isNull);
    });
  }
}
