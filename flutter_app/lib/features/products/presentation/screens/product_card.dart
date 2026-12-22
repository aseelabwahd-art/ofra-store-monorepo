import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/constants/api_constants.dart';
import '../../../../core/theme/app_theme.dart';
import '../../data/product_model.dart';
import '../viewmodels/products_viewmodel.dart';

String cardImageUrl(String original) {
  final uri = Uri.tryParse(original);
  if (uri == null ||
      uri.host != 'cdn.shopify.com' ||
      uri.scheme != 'https' ||
      uri.queryParameters.keys.any((key) => key != 'v')) {
    return original;
  }
  return uri
      .replace(queryParameters: {...uri.queryParameters, 'width': '360'})
      .toString();
}

typedef _Selection = (Object, String);

class _QuickCart extends Notifier<_Selection?> {
  @override
  _Selection? build() => null;
  void select(_Selection? value) => state = value;
  void leave(_Selection value) {
    if (state == value) state = null;
  }
}

final _quickCart = NotifierProvider<_QuickCart, _Selection?>(_QuickCart.new);

class StoreProductCard extends ConsumerStatefulWidget {
  static const double height = 286;
  static const maxWidth = 228.0;
  static const spacing = 10.0;
  static const grid = SliverGridDelegateWithMaxCrossAxisExtent(
    maxCrossAxisExtent: maxWidth,
    mainAxisExtent: height,
    crossAxisSpacing: spacing,
    mainAxisSpacing: 12,
  );

  final ProductModel product;
  final VoidCallback onDetails;
  final VoidCallback? onCheckout;
  final bool english;
  final Map<String, dynamic> controls;
  const StoreProductCard({
    super.key,
    required this.product,
    required this.onDetails,
    required this.onCheckout,
    this.english = false,
    this.controls = const {},
  });

  @override
  ConsumerState<StoreProductCard> createState() => _CardState();
}

class _CardState extends ConsumerState<StoreProductCard> {
  final _token = Object();
  Color _color(String key, Color fallback) {
    final text = widget.controls[key]?.toString().trim() ?? '';
    if (!RegExp(r'^#[0-9a-fA-F]{6}$').hasMatch(text)) return fallback;
    return Color(0xff000000 | int.parse(text.substring(1), radix: 16));
  }

  @override
  Widget build(BuildContext context) {
    final product = widget.product;
    final controls = widget.controls;
    final english = widget.english;
    final onDetails = widget.onDetails;
    final onCheckout = widget.onCheckout;
    final key = (_token, product.id.toString());
    final selected = ref.watch(_quickCart.select((value) => value == key));
    final selection = ref.read(_quickCart.notifier);
    final currency = ref.watch(currencyProvider);
    final name = english ? product.nameEn ?? product.nameAr : product.nameAr;
    final available = product.isInStock;
    final quickImage = controls['quick_image_url']?.toString().trim() ?? '';
    final image = product.mainImageUrl ?? product.galleryUrls.firstOrNull;
    void add(bool checkout) {
      if (product.variants.isNotEmpty) return onDetails();
      final items = ref.read(cartProvider);
      final quantity =
          items
              .where((i) => i.product.id == product.id)
              .firstOrNull
              ?.quantity ??
          0;
      final full = quantity >= product.quantityLimit;
      if (!full) ref.read(cartProvider.notifier).addItem(product);
      if (checkout) {
        onCheckout?.call();
        return;
      }
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(
          SnackBar(
            duration: const Duration(seconds: 2),
            content: Text(
              full
                  ? 'بلغت الكمية المتاحة في السلة'
                  : 'تمت إضافة $name إلى السلة',
            ),
          ),
        );
    }

    Widget buyButton() {
      final background = _color('ctrl_buy_now_bg', AppColors.black);
      final foreground = _color('ctrl_buy_now_text', Colors.white);
      final label = english ? 'Buy now' : 'اشترِ الآن';
      return SizedBox(
        height: 44,
        child: TextButton(
          onPressed: available && onCheckout != null ? () => add(true) : null,
          style: TextButton.styleFrom(
            backgroundColor: background,
            foregroundColor: foreground,
            disabledForegroundColor: Colors.white70,
            padding: const EdgeInsets.symmetric(horizontal: 5),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(10),
            ),
          ),
          child: FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              label,
              style: TextStyle(
                fontWeight: FontWeight.bold,
                fontFamily: controls['ctrl_buy_now_font'],
              ),
            ),
          ),
        ),
      );
    }

    return MouseRegion(
      onEnter: (_) => selection.select(available ? key : null),
      onExit: (_) => selection.leave(key),
      child: Material(
        color: Colors.white,
        clipBehavior: Clip.antiAlias,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: BorderSide(
            color: product.isFeatured
                ? AppColors.metallicGold
                : AppColors.borderGray,
          ),
        ),
        child: Padding(
          padding: const EdgeInsets.all(8),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Expanded(
                child: InkWell(
                  onTap: onDetails,
                  child: Column(
                    children: [
                      Expanded(
                        child: GestureDetector(
                          key: const ValueKey('product-photo'),
                          behavior: HitTestBehavior.opaque,
                          onTap: () {
                            if (!available || selected) {
                              onDetails();
                            } else {
                              selection.select(key);
                            }
                          },
                          child: Stack(
                            fit: StackFit.expand,
                            children: [
                              SizedBox.expand(
                                child: image == null || image.isEmpty
                                    ? const Icon(
                                        Icons.shopping_bag_outlined,
                                        size: 40,
                                      )
                                    : Image.network(
                                        cardImageUrl(image),
                                        cacheWidth: 360,
                                        fit: BoxFit.contain,
                                        errorBuilder: (_, error, _) {
                                          if (cardImageUrl(image) != image) {
                                            return Image.network(
                                              image,
                                              fit: BoxFit.contain,
                                              cacheWidth: 360,
                                              errorBuilder: (_, _, _) =>
                                                  const Icon(
                                                    Icons.broken_image_outlined,
                                                  ),
                                            );
                                          }
                                          return const Icon(
                                            Icons.broken_image_outlined,
                                          );
                                        },
                                      ),
                              ),
                              if (available && selected)
                                PositionedDirectional(
                                  top: 0,
                                  end: 0,
                                  child: IconButton(
                                    iconSize: 19,
                                    tooltip: english
                                        ? 'Quick add'
                                        : 'إضافة سريعة',
                                    style: IconButton.styleFrom(
                                      backgroundColor: _color(
                                        'quick_bg_color',
                                        AppColors.metallicGold,
                                      ),
                                      foregroundColor: _color(
                                        'quick_icon_color',
                                        const Color(0xff0d0d0d),
                                      ),
                                    ),
                                    onPressed: () => add(false),
                                    icon: quickImage.isEmpty
                                        ? const Icon(Icons.add_shopping_cart)
                                        : !RegExp(
                                            r'^(https?://|data:image/|\./|/)',
                                            caseSensitive: false,
                                          ).hasMatch(quickImage)
                                        ? Text(
                                            quickImage,
                                            style: TextStyle(
                                              color: _color(
                                                'quick_icon_color',
                                                const Color(0xff0d0d0d),
                                              ),
                                              fontSize: 18,
                                            ),
                                          )
                                        : Image.network(
                                            quickImage,
                                            color:
                                                controls.containsKey(
                                                  'quick_icon_color',
                                                )
                                                ? _color(
                                                    'quick_icon_color',
                                                    const Color(0xff0d0d0d),
                                                  )
                                                : null,
                                            width: 22,
                                            height: 22,
                                            errorBuilder: (_, error, _) =>
                                                const Icon(
                                                  Icons.add_shopping_cart,
                                                ),
                                          ),
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        name,
                        textAlign: TextAlign.center,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontFamily: product.fontFamily,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      FittedBox(
                        fit: BoxFit.scaleDown,
                        child: Row(
                          children: [
                            if (product.hasDiscount)
                              Text(
                                '${ApiConstants.formatPriceFromYer(product.basePrice, currency)}  ',
                                style: const TextStyle(
                                  decoration: TextDecoration.lineThrough,
                                  color: AppColors.mutedText,
                                ),
                              ),
                            Text(
                              ApiConstants.formatPriceFromYer(
                                product.effectivePrice,
                                currency,
                              ),
                              style: const TextStyle(
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ],
                        ),
                      ),
                      if (!available)
                        Text(
                          english ? 'Out of stock' : 'نفد المخزون',
                          style: const TextStyle(color: AppColors.errorRed),
                        ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 6),
              buyButton(),
            ],
          ),
        ),
      ),
    );
  }
}
