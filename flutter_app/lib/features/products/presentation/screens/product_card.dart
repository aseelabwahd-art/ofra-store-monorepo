import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/constants/api_constants.dart';
import '../../../../core/theme/app_theme.dart';
import '../../data/product_model.dart';
import '../viewmodels/products_viewmodel.dart';

class StoreProductCard extends ConsumerWidget {
  static const double height = 334;
  static const grid = SliverGridDelegateWithMaxCrossAxisExtent(
    maxCrossAxisExtent: 228,
    mainAxisExtent: height,
    crossAxisSpacing: 10,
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

  Color _color(String key, Color fallback) {
    final text = controls[key]?.toString().trim() ?? '';
    if (!RegExp(r'^#[0-9a-fA-F]{6}$').hasMatch(text)) return fallback;
    return Color(0xff000000 | int.parse(text.substring(1), radix: 16));
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final currency = ref.watch(currencyProvider);
    final name = english ? product.nameEn ?? product.nameAr : product.nameAr;
    final available = product.isInStock;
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

    Widget action(bool checkout) {
      final key = checkout ? 'buy_now' : 'add_cart';
      final background = _color(
        'ctrl_${key}_bg',
        checkout ? AppColors.black : AppColors.offWhite,
      );
      final foreground = _color(
        'ctrl_${key}_text',
        checkout ? Colors.white : AppColors.black,
      );
      final label = checkout
          ? (english ? 'Buy now' : 'اشترِ الآن')
          : (english ? 'Add to cart' : 'أضف إلى السلة');
      return SizedBox(
        height: 44,
        child: TextButton(
          onPressed: available && (!checkout || onCheckout != null)
              ? () => add(checkout)
              : null,
          style: TextButton.styleFrom(
            backgroundColor: background,
            foregroundColor: foreground,
            disabledForegroundColor: checkout ? Colors.white70 : Colors.black54,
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
                fontFamily: controls['ctrl_${key}_font'],
              ),
            ),
          ),
        ),
      );
    }

    return Material(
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
                      child: SizedBox.expand(
                        child: image == null || image.isEmpty
                            ? const Icon(Icons.shopping_bag_outlined, size: 40)
                            : Image.network(
                                image,
                                cacheWidth: 512,
                                fit: BoxFit.contain,
                                errorBuilder: (_, error, _) {
                                  debugPrint('Product image: $error');
                                  return const Icon(
                                    Icons.broken_image_outlined,
                                  );
                                },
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
                            style: const TextStyle(fontWeight: FontWeight.bold),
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
            action(true),
            const SizedBox(height: 4),
            action(false),
          ],
        ),
      ),
    );
  }
}
