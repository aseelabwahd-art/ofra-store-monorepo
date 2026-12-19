import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:ofra_store_app/core/constants/api_constants.dart';
import 'package:ofra_store_app/features/products/data/product_model.dart';
import 'package:ofra_store_app/features/products/presentation/screens/product_details_screen.dart';
import 'package:ofra_store_app/features/products/presentation/viewmodels/products_viewmodel.dart';

class _Catalog extends CatalogViewModel {
  @override
  CatalogState build() => CatalogState(
    items: [
      ProductModel.fromJson({
        'id': 'b',
        'name_ar': 'Other',
        'stock_quantity': 1,
      }),
    ],
  );
}

void main() {
  test(
    'admin media and legacy gallery URLs coexist, invalid variants are ignored',
    () {
      final product = ProductModel.fromJson({
        'id': 'a',
        'sku': 'sku',
        'slug': 'slug',
        'base_price': 0,
        'gallery_images': [
          'a',
          {'url': 'b'},
        ],
        'gallery_urls': ['b', 'c'],
        'description_images': [
          {'src': 'd'},
          null,
        ],
        'variants': [
          null,
          'invalid',
          {'option_name': 'red', 'sku': 'red-sku', 'price': 5},
        ],
      });
      expect(product.allImages, ['a', 'b', 'c']);
      expect(product.descriptionImages, ['d']);
      expect(product.variants.single.sku, 'red-sku');
      expect(product.variants.single.effectivePrice, 5);
      expect(product.effectivePrice, 0);
    },
  );
  testWidgets('Variants, quantity and checkout on a narrow phone', (t) async {
    t.view.physicalSize = const Size(320, 1000);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.resetPhysicalSize);
    addTearDown(t.view.resetDevicePixelRatio);
    final product = ProductModel.fromJson({
      'id': 'a',
      'name_ar': 'Perfume',
      'description_ar': 'Notes',
      'base_price': 100,
      'variants': [
        {'option_name': 'Small', 'price': 50, 'stock_quantity': 1},
        {'option_name': 'Large', 'sku': 'LG', 'price': 80, 'stock_quantity': 2},
      ],
    });
    var opened = false;
    await t.pumpWidget(
      ProviderScope(
        overrides: [catalogViewModelProvider.overrideWith(_Catalog.new)],
        child: MaterialApp(
          home: ProductDetailsScreen(
            initialProduct: product,
            onOpenCart: () {
              opened = true;
            },
          ),
        ),
      ),
    );
    await t.pumpAndSettle();
    final container = ProviderScope.containerOf(
      t.element(find.byType(ProductDetailsScreen)),
    );
    final buy = find.text('الشراء الآن');
    final add = find.text('إضافة إلى السلة');
    final quantity = find.byKey(const ValueKey('quantity'));
    final name = find.text('Perfume');
    final price = find.text(
      ApiConstants.formatPriceFromYer(50, AppCurrency.yer),
    );
    expect(
      t.getBottomLeft(find.byType(AspectRatio).first).dy,
      lessThan(t.getTopLeft(name).dy),
    );
    expect(t.getCenter(name).dy, lessThan(t.getCenter(price).dy));
    expect(t.getCenter(name).dy, lessThan(t.getCenter(find.text('Large')).dy));
    expect(
      t.getCenter(price).dy,
      greaterThan(t.getCenter(find.text('Large')).dy),
    );
    expect(t.getCenter(price).dy, lessThan(t.getCenter(buy).dy));
    expect(t.getCenter(buy).dx, greaterThan(t.getCenter(add).dx));
    expect(t.getCenter(add).dx, greaterThan(t.getCenter(quantity).dx));
    expect(t.getCenter(quantity).dy, closeTo(t.getCenter(add).dy, 1));
    expect(t.getCenter(buy).dy, closeTo(t.getCenter(add).dy, 1));
    expect(
      t.getCenter(buy).dy,
      greaterThan(t.getCenter(find.text('Large')).dy),
    );
    expect(t.getCenter(buy).dy, lessThan(t.getCenter(find.text('Notes')).dy));
    expect(
      t.getCenter(find.text('Notes')).dy,
      lessThan(t.getCenter(find.text('منتجات مقترحة لك')).dy),
    );
    await t.tap(add);
    await t.pumpAndSettle();
    expect(opened, false);
    await t.tap(find.text('Large'));
    await t.pumpAndSettle();
    expect(find.text('SKU: LG'), findsOneWidget);
    expect(find.text('متوفر (2)'), findsOneWidget);
    expect(
      find.text(ApiConstants.formatPriceFromYer(80, AppCurrency.yer)),
      findsOneWidget,
    );
    for (final icon in [Icons.add, Icons.remove, Icons.add]) {
      await t.tap(find.byIcon(icon).first);
      await t.pump();
    }
    expect(t.widget<Text>(quantity).data, '2');
    expect(
      t
          .widget<IconButton>(find.widgetWithIcon(IconButton, Icons.add).first)
          .onPressed,
      isNull,
    );
    await t.tap(buy);
    await t.pumpAndSettle();
    expect(opened, true);
    final cart = container.read(cartProvider);
    expect(cart.length, 2);
    expect(cart.last.product.variantName, 'Large');
    expect(cart.last.lineTotalYer, 160);
  });
}
