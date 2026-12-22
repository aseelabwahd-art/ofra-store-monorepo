import '../../../checkout/presentation/screens/checkout_screen.dart';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/constants/api_constants.dart';
import '../../../../core/theme/app_theme.dart';
import '../../data/product_model.dart';
import '../../data/product_suggestions.dart';
import '../viewmodels/products_viewmodel.dart';

class ProductDetailsScreen extends ConsumerStatefulWidget {
  final ProductModel initialProduct;
  final VoidCallback? onOpenCart;
  final void Function(ProductModel suggestedProduct)? onSelectSuggestedProduct;
  final bool isModalSheet;
  final List<ProductModel>? suggestions;

  const ProductDetailsScreen({
    super.key,
    required this.initialProduct,
    this.suggestions,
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
  String? _variantKey;
  int _quantity = 1;

  void _checkout() {
    if (widget.onOpenCart != null) {
      widget.onOpenCart!();
    } else {
      Navigator.of(
        context,
      ).push(MaterialPageRoute<void>(builder: (_) => const CheckoutScreen()));
    }
  }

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
    final cart = ref.watch(cartProvider);
    final cartCount = cart.fold<int>(0, (sum, item) => sum + item.quantity);

    final suggestedProducts =
        widget.suggestions ??
        productSuggestions<ProductModel>(
          widget.initialProduct.id,
          ref.watch(catalogViewModelProvider).items,
          idOf: (p) => p.id,
          toProduct: (p) => p,
        );

    final detailsAsync = widget.initialProduct.slug.isNotEmpty
        ? ref.watch(productDetailsProvider(widget.initialProduct.slug))
        : null;

    final details = detailsAsync?.asData?.value ?? widget.initialProduct;
    final options = details.variants.isEmpty
        ? widget.initialProduct.variants
        : details.variants;
    final product =
        options.where((v) => v.cartKey == _variantKey).firstOrNull ??
        options.where((v) => v.isInStock).firstOrNull ??
        options.firstOrNull ??
        details;
    final images = {
      ...product.allImages,
      ...widget.initialProduct.allImages,
    }.toList();
    final descriptionImages = product.descriptionImages.isNotEmpty
        ? product.descriptionImages
        : widget.initialProduct.descriptionImages;
    final safeIndex = images.isEmpty
        ? 0
        : _selectedImageIndex.clamp(0, images.length - 1);

    final inCart =
        cart
            .where((item) => item.product.cartKey == product.cartKey)
            .firstOrNull
            ?.quantity ??
        0;
    final remaining = product.quantityLimit - inCart;
    final canAdd = product.isInStock && remaining > 0;
    final quantity = canAdd ? _quantity.clamp(1, remaining) : 0;
    void add({bool checkout = false}) {
      if (!canAdd) return;
      final messenger = ScaffoldMessenger.of(context)..hideCurrentSnackBar();
      ref.read(cartProvider.notifier).addItem(product, quantity: quantity);
      if (checkout) {
        _checkout();
      } else {
        messenger.showSnackBar(
          SnackBar(
            content: Text(
              'تمت إضافة ($quantity) من "${product.nameAr}" إلى السلة',
            ),
            backgroundColor: AppColors.black,
          ),
        );
      }
    }

    return Scaffold(
      appBar: AppBar(
        leading: widget.isModalSheet
            ? IconButton(
                tooltip: 'إغلاق',
                icon: const Icon(Icons.close, color: AppColors.white),
                onPressed: () => Navigator.of(context).pop(),
              )
            : null,
        title: const Text('تفاصيل المنتج'),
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
                onPressed: _checkout,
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
                    ? Stack(
                        fit: StackFit.expand,
                        children: [
                          PageView.builder(
                            key: ValueKey(product.cartKey),
                            itemCount: images.length,
                            onPageChanged: (index) =>
                                setState(() => _selectedImageIndex = index),
                            itemBuilder: (_, index) => CachedNetworkImage(
                              imageUrl: images[index],
                              fit: BoxFit.contain,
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
                            ),
                          ),
                          if (images.length > 1)
                            PositionedDirectional(
                              bottom: 10,
                              end: 10,
                              child: DecoratedBox(
                                decoration: BoxDecoration(
                                  color: Colors.black54,
                                  borderRadius: BorderRadius.circular(12),
                                ),
                                child: Padding(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 10,
                                    vertical: 3,
                                  ),
                                  child: Text(
                                    '${safeIndex + 1} / ${images.length}',
                                    textDirection: TextDirection.ltr,
                                    style: const TextStyle(color: Colors.white),
                                  ),
                                ),
                              ),
                            ),
                        ],
                      )
                    : const Icon(
                        Icons.spa_outlined,
                        size: 48,
                        color: AppColors.metallicGold,
                      ),
              ),
            ),
          ),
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
                Flexible(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 150),
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.white,
                        borderRadius: BorderRadius.circular(6),
                        border: Border.all(color: AppColors.borderGray),
                      ),
                      child: SingleChildScrollView(
                        scrollDirection: Axis.horizontal,
                        child: Text(
                          'SKU: ${product.sku}',
                          maxLines: 1,
                          softWrap: false,
                          textDirection: TextDirection.ltr,
                          style: const TextStyle(
                            color: AppColors.mutedText,
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          ),
          if (options.isNotEmpty) ...[
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 4,
              children: [
                for (final option in options)
                  ChoiceChip(
                    label: Text(
                      option.isInStock
                          ? option.variantName!
                          : '${option.variantName!} (نفد)',
                    ),
                    selected: option == product,
                    onSelected: (_) => setState(() {
                      _variantKey = option.cartKey;
                      _selectedImageIndex = 0;
                      _quantity = 1;
                    }),
                  ),
              ],
            ),
          ],
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AppColors.white,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.metallicGold, width: 0.7),
            ),
            child: Wrap(
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 10,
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
                Text(
                  product.isInStock && remaining <= 0
                      ? 'الكمية المتاحة في السلة'
                      : !product.manageStock
                      ? 'متوفر'
                      : product.isInStock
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
          const SizedBox(height: 16),
          Row(
            textDirection: TextDirection.rtl,
            children: [
              Expanded(
                child: ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(horizontal: 4),
                    minimumSize: const Size(0, 48),
                  ),
                  onPressed: canAdd ? () => add(checkout: true) : null,
                  child: const FittedBox(
                    fit: BoxFit.scaleDown,
                    child: Text('الشراء الآن'),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: OutlinedButton(
                  style: OutlinedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(horizontal: 4),
                    minimumSize: const Size(0, 48),
                  ),
                  onPressed: canAdd ? () => add() : null,
                  child: const FittedBox(
                    fit: BoxFit.scaleDown,
                    child: Text('إضافة إلى السلة'),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Container(
                width: 112,
                height: 48,
                decoration: BoxDecoration(
                  border: Border.all(color: AppColors.borderGray),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Row(
                  textDirection: TextDirection.ltr,
                  children: [
                    IconButton(
                      tooltip: 'تقليل الكمية',
                      padding: EdgeInsets.zero,
                      constraints: const BoxConstraints.tightFor(
                        width: 38,
                        height: 46,
                      ),
                      style: IconButton.styleFrom(
                        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      ),
                      icon: const Icon(Icons.remove, size: 18),
                      onPressed: quantity > 1
                          ? () => setState(() => _quantity = quantity - 1)
                          : null,
                    ),
                    Expanded(
                      child: Center(
                        child: FittedBox(
                          fit: BoxFit.scaleDown,
                          child: Text(
                            '$quantity',
                            key: const ValueKey('quantity'),
                            semanticsLabel: 'الكمية $quantity',
                          ),
                        ),
                      ),
                    ),
                    IconButton(
                      tooltip: 'زيادة الكمية',
                      padding: EdgeInsets.zero,
                      constraints: const BoxConstraints.tightFor(
                        width: 38,
                        height: 46,
                      ),
                      style: IconButton.styleFrom(
                        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      ),
                      icon: const Icon(Icons.add, size: 18),
                      onPressed: canAdd && quantity < remaining
                          ? () => setState(() => _quantity = quantity + 1)
                          : null,
                    ),
                  ],
                ),
              ),
            ],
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
          for (final url in descriptionImages)
            if (['http', 'https'].contains(Uri.tryParse(url)?.scheme))
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: CachedNetworkImage(
                  imageUrl: url,
                  fit: BoxFit.contain,
                  memCacheWidth: 1080,
                  errorWidget: (_, _, _) => const SizedBox.shrink(),
                ),
              ),
          if (detailsAsync != null && detailsAsync.isLoading) ...[
            const SizedBox(height: 12),
            const Center(
              child: LinearProgressIndicator(color: AppColors.metallicGold),
            ),
          ],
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
                      if (item.variants.isNotEmpty) {
                        _openSuggested(context, item);
                        return;
                      }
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
