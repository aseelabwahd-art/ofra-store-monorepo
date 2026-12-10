import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/constants/api_constants.dart';
import '../../../../core/theme/app_theme.dart';
import '../../data/product_model.dart';
import '../viewmodels/products_viewmodel.dart';

class ProductDetailsScreen extends ConsumerStatefulWidget {
  final ProductModel initialProduct;
  final VoidCallback? onOpenCart;
  final void Function(ProductModel suggestedProduct)? onSelectSuggestedProduct;
  final bool isModalSheet;

  const ProductDetailsScreen({
    super.key,
    required this.initialProduct,
    this.onOpenCart,
    this.onSelectSuggestedProduct,
    this.isModalSheet = false,
  });

  @override
  ConsumerState<ProductDetailsScreen> createState() =>
      _ProductDetailsScreenState();
}

class _ProductDetailsScreenState extends ConsumerState<ProductDetailsScreen> {
  int _selectedImageIndex = 0;
  int _quantity = 1;

  void _openSuggested(BuildContext context, ProductModel suggested) {
    if (widget.onSelectSuggestedProduct != null) {
      widget.onSelectSuggestedProduct!.call(suggested);
      return;
    }
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ProductDetailsScreen(
          initialProduct: suggested,
          onOpenCart: widget.onOpenCart,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final currency = ref.watch(currencyProvider);
    final cartCount = ref
        .watch(cartProvider)
        .fold<int>(0, (sum, item) => sum + item.quantity);

    final catalogState = ref.watch(catalogViewModelProvider);
    final suggestedProducts = catalogState.items
        .where((p) => p.id != widget.initialProduct.id && p.isInStock)
        .take(6)
        .toList();

    final detailsAsync = widget.initialProduct.slug.isNotEmpty
        ? ref.watch(productDetailsProvider(widget.initialProduct.slug))
        : null;

    final product = detailsAsync?.asData?.value ?? widget.initialProduct;
    final images = product.allImages;
    final safeIndex = images.isEmpty
        ? 0
        : _selectedImageIndex.clamp(0, images.length - 1);

    final maxQty = product.stockQuantity > 0 ? product.stockQuantity : 10;
    final currentQty = _quantity.clamp(1, maxQty);

    return Scaffold(
      appBar: AppBar(
        leading: widget.isModalSheet
            ? IconButton(
                tooltip: 'إغلاق',
                icon: const Icon(Icons.close, color: AppColors.white),
                onPressed: () => Navigator.of(context).pop(),
              )
            : null,
        title: Text(
          product.nameAr,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
        actions: [
          Stack(
            alignment: Alignment.center,
            children: [
              IconButton(
                tooltip: 'السلة',
                icon: const Icon(
                  Icons.shopping_bag_outlined,
                  color: AppColors.white,
                ),
                onPressed: widget.onOpenCart,
              ),
              if (cartCount > 0)
                Positioned(
                  top: 7,
                  left: 7,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 5,
                      vertical: 1,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.metallicGold,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Text(
                      '$cartCount',
                      style: const TextStyle(
                        color: AppColors.black,
                        fontSize: 10,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(14),
        children: [
          AspectRatio(
            aspectRatio: 1.05,
            child: Container(
              decoration: BoxDecoration(
                color: AppColors.white,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: AppColors.borderGray),
              ),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(14),
                child: images.isNotEmpty
                    ? CachedNetworkImage(
                        imageUrl: images[safeIndex],
                        fit: BoxFit.cover,
                        placeholder: (_, _) => const Center(
                          child: CircularProgressIndicator(
                            color: AppColors.metallicGold,
                          ),
                        ),
                        errorWidget: (_, _, _) => const Icon(
                          Icons.spa_outlined,
                          size: 48,
                          color: AppColors.metallicGold,
                        ),
                      )
                    : const Icon(
                        Icons.spa_outlined,
                        size: 48,
                        color: AppColors.metallicGold,
                      ),
              ),
            ),
          ),
          if (images.length > 1) ...[
            const SizedBox(height: 10),
            SizedBox(
              height: 64,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: images.length,
                separatorBuilder: (_, _) => const SizedBox(width: 8),
                itemBuilder: (context, index) {
                  final selected = index == safeIndex;
                  return InkWell(
                    onTap: () => setState(() => _selectedImageIndex = index),
                    borderRadius: BorderRadius.circular(8),
                    child: Container(
                      width: 64,
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(
                          color: selected
                              ? AppColors.metallicGold
                              : AppColors.borderGray,
                          width: selected ? 2 : 1,
                        ),
                      ),
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(7),
                        child: CachedNetworkImage(
                          imageUrl: images[index],
                          fit: BoxFit.cover,
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
          ],
          const SizedBox(height: 16),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      product.nameAr,
                      style: const TextStyle(
                        color: AppColors.black,
                        fontSize: 19,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    if (product.nameEn != null &&
                        product.nameEn!.trim().isNotEmpty) ...[
                      const SizedBox(height: 2),
                      Text(
                        product.nameEn!,
                        style: const TextStyle(
                          color: AppColors.mutedText,
                          fontSize: 13,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              if (product.sku.isNotEmpty)
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 4,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.white,
                    borderRadius: BorderRadius.circular(6),
                    border: Border.all(color: AppColors.borderGray),
                  ),
                  child: Text(
                    'SKU: ${product.sku}',
                    style: const TextStyle(
                      color: AppColors.mutedText,
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AppColors.white,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.metallicGold, width: 0.7),
            ),
            child: Row(
              children: [
                Text(
                  ApiConstants.formatPriceFromYer(
                    product.effectivePrice,
                    currency,
                  ),
                  style: const TextStyle(
                    color: AppColors.black,
                    fontSize: 18,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                if (product.hasDiscount) ...[
                  const SizedBox(width: 10),
                  Text(
                    ApiConstants.formatPriceFromYer(
                      product.basePrice,
                      currency,
                    ),
                    style: const TextStyle(
                      color: AppColors.mutedText,
                      fontSize: 13,
                      decoration: TextDecoration.lineThrough,
                    ),
                  ),
                ],
                const Spacer(),
                Text(
                  product.isInStock
                      ? 'متوفر (${product.stockQuantity})'
                      : 'نفدت الكمية',
                  style: TextStyle(
                    color: product.isInStock
                        ? AppColors.successGreen
                        : AppColors.errorRed,
                    fontWeight: FontWeight.w700,
                    fontSize: 12.5,
                  ),
                ),
              ],
            ),
          ),
          if (product.shortDescriptionAr != null &&
              product.shortDescriptionAr!.trim().isNotEmpty) ...[
            const SizedBox(height: 14),
            Text(
              product.shortDescriptionAr!.trim(),
              style: const TextStyle(
                color: AppColors.charcoal,
                fontSize: 14,
                height: 1.5,
              ),
            ),
          ],
          if (product.descriptionAr != null &&
              product.descriptionAr!.trim().isNotEmpty) ...[
            const SizedBox(height: 14),
            const Text(
              'التفاصيل الكاملة',
              style: TextStyle(
                color: AppColors.black,
                fontSize: 15,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 6),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.white,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppColors.borderGray),
              ),
              child: Text(
                product.descriptionAr!.trim(),
                style: const TextStyle(
                  color: AppColors.charcoal,
                  fontSize: 13.5,
                  height: 1.6,
                ),
              ),
            ),
          ],
          if (detailsAsync != null && detailsAsync.isLoading) ...[
            const SizedBox(height: 12),
            const Center(
              child: LinearProgressIndicator(color: AppColors.metallicGold),
            ),
          ],
          const SizedBox(height: 20),
          Row(
            children: [
              Container(
                decoration: BoxDecoration(
                  color: AppColors.white,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: AppColors.borderGray),
                ),
                child: Row(
                  children: [
                    IconButton(
                      icon: const Icon(Icons.remove, size: 18),
                      onPressed: currentQty > 1
                          ? () => setState(() => _quantity = currentQty - 1)
                          : null,
                    ),
                    Text(
                      '$currentQty',
                      style: const TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 14,
                      ),
                    ),
                    IconButton(
                      icon: const Icon(Icons.add, size: 18),
                      onPressed: currentQty < maxQty
                          ? () => setState(() => _quantity = currentQty + 1)
                          : null,
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: ElevatedButton.icon(
                  icon: const Icon(Icons.add_shopping_cart, size: 18),
                  label: const Text('إضافة إلى السلة'),
                  onPressed: product.isInStock
                      ? () {
                          ref
                              .read(cartProvider.notifier)
                              .addItem(product, quantity: currentQty);
                          ScaffoldMessenger.of(context).hideCurrentSnackBar();
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              content: Text(
                                'تمت إضافة ($currentQty) من "${product.nameAr}"',
                              ),
                              backgroundColor: AppColors.black,
                            ),
                          );
                        }
                      : null,
                ),
              ),
            ],
          ),
          if (suggestedProducts.isNotEmpty) ...[
            const SizedBox(height: 24),
            const Divider(color: AppColors.borderGray),
            const SizedBox(height: 10),
            const Row(
              children: [
                Icon(
                  Icons.auto_awesome,
                  size: 18,
                  color: AppColors.metallicGold,
                ),
                SizedBox(width: 6),
                Text(
                  'منتجات مقترحة لك',
                  style: TextStyle(
                    color: AppColors.black,
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            SizedBox(
              height: 215,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: suggestedProducts.length,
                separatorBuilder: (_, _) => const SizedBox(width: 10),
                itemBuilder: (context, index) {
                  final item = suggestedProducts[index];
                  return _SuggestedProductCard(
                    product: item,
                    currency: currency,
                    onTap: () => _openSuggested(context, item),
                    onAddToCart: () {
                      ref.read(cartProvider.notifier).addItem(item);
                      ScaffoldMessenger.of(context).hideCurrentSnackBar();
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(
                          content: Text('تمت إضافة "${item.nameAr}" إلى السلة'),
                          backgroundColor: AppColors.black,
                          duration: const Duration(seconds: 1),
                        ),
                      );
                    },
                  );
                },
              ),
            ),
          ],
          const SizedBox(height: 12),
        ],
      ),
    );
  }
}

class _SuggestedProductCard extends StatelessWidget {
  final ProductModel product;
  final AppCurrency currency;
  final VoidCallback? onTap;
  final VoidCallback? onAddToCart;

  const _SuggestedProductCard({
    required this.product,
    required this.currency,
    this.onTap,
    this.onAddToCart,
  });

  @override
  Widget build(BuildContext context) {
    final priceText = ApiConstants.formatPriceFromYer(
      product.effectivePrice,
      currency,
    );

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        width: 142,
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppColors.borderGray),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: ClipRRect(
                borderRadius: const BorderRadius.vertical(
                  top: Radius.circular(11),
                ),
                child:
                    (product.mainImageUrl != null &&
                        product.mainImageUrl!.isNotEmpty)
                    ? CachedNetworkImage(
                        imageUrl: product.mainImageUrl!,
                        fit: BoxFit.cover,
                        placeholder: (_, _) => Container(
                          color: AppColors.offWhite,
                          child: const Center(
                            child: CircularProgressIndicator(
                              strokeWidth: 1.8,
                              color: AppColors.metallicGold,
                            ),
                          ),
                        ),
                        errorWidget: (_, _, _) => Container(
                          color: AppColors.offWhite,
                          child: const Icon(
                            Icons.spa_outlined,
                            color: AppColors.metallicGold,
                            size: 26,
                          ),
                        ),
                      )
                    : Container(
                        color: AppColors.offWhite,
                        child: const Icon(
                          Icons.spa_outlined,
                          color: AppColors.metallicGold,
                          size: 26,
                        ),
                      ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    product.nameAr,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: AppColors.black,
                      fontWeight: FontWeight.w700,
                      fontSize: 11.5,
                      height: 1.25,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    priceText,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: AppColors.black,
                      fontWeight: FontWeight.w800,
                      fontSize: 11.5,
                    ),
                  ),
                  const SizedBox(height: 6),
                  SizedBox(
                    height: 28,
                    width: double.infinity,
                    child: ElevatedButton(
                      style: ElevatedButton.styleFrom(
                        padding: EdgeInsets.zero,
                        minimumSize: const Size(double.infinity, 28),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(7),
                          side: const BorderSide(
                            color: AppColors.metallicGold,
                            width: 0.6,
                          ),
                        ),
                      ),
                      onPressed: onAddToCart,
                      child: const Text(
                        'أضف للسلة',
                        style: TextStyle(fontSize: 10.5),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
