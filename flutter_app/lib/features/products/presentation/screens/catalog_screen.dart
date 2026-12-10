import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/constants/api_constants.dart';
import '../../../../core/theme/app_theme.dart';
import '../../data/product_model.dart';
import '../viewmodels/products_viewmodel.dart';
import 'product_details_screen.dart';

class CatalogScreen extends ConsumerStatefulWidget {
  final VoidCallback? onOpenCart;
  final void Function(ProductModel product)? onOpenProduct;

  const CatalogScreen({super.key, this.onOpenCart, this.onOpenProduct});

  @override
  ConsumerState<CatalogScreen> createState() => _CatalogScreenState();
}

class _CatalogScreenState extends ConsumerState<CatalogScreen> {
  final TextEditingController _searchController = TextEditingController();
  final ScrollController _scrollController = ScrollController();

  @override
  void initState() {
    super.initState();
    _scrollController.addListener(_onScroll);
  }

  void _onScroll() {
    if (_scrollController.position.pixels >=
        _scrollController.position.maxScrollExtent - 240) {
      ref.read(catalogViewModelProvider.notifier).loadMore();
    }
  }

  @override
  void dispose() {
    _searchController.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  void _submitSearch() {
    ref
        .read(catalogViewModelProvider.notifier)
        .loadInitial(search: _searchController.text.trim());
  }

  void _openProductModalOrScreen(ProductModel product) {
    if (widget.onOpenProduct != null) {
      widget.onOpenProduct!.call(product);
      return;
    }
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => FractionallyScaleModal(
        child: ProductDetailsScreen(
          initialProduct: product,
          isModalSheet: true,
          onOpenCart: () {
            Navigator.of(ctx).pop();
            widget.onOpenCart?.call();
          },
          onSelectSuggestedProduct: (suggested) {
            Navigator.of(ctx).pop();
            _openProductModalOrScreen(suggested);
          },
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final catalogState = ref.watch(catalogViewModelProvider);
    final currency = ref.watch(currencyProvider);
    final cartItems = ref.watch(cartProvider);
    final cartCount = cartItems.fold<int>(0, (sum, e) => sum + e.quantity);

    return Scaffold(
      appBar: AppBar(
        title: const Text('OFRA STORE | أوفرا ستور'),
        actions: [
          PopupMenuButton<AppCurrency>(
            tooltip: 'تغيير العملة',
            icon: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  currency.symbol,
                  style: const TextStyle(
                    color: AppColors.metallicGold,
                    fontWeight: FontWeight.bold,
                    fontSize: 13,
                  ),
                ),
                const SizedBox(width: 2),
                const Icon(
                  Icons.keyboard_arrow_down,
                  color: AppColors.metallicGold,
                  size: 18,
                ),
              ],
            ),
            onSelected: (selected) {
              ref.read(currencyProvider.notifier).setCurrency(selected);
            },
            itemBuilder: (context) => AppCurrency.values
                .map(
                  (c) => PopupMenuItem<AppCurrency>(
                    value: c,
                    child: Text('${c.labelAr} (${c.symbol})'),
                  ),
                )
                .toList(),
          ),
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
          const SizedBox(width: 4),
        ],
      ),
      body: Column(
        children: [
          Container(
            color: AppColors.black,
            padding: const EdgeInsets.fromLTRB(12, 4, 12, 14),
            child: Column(
              children: [
                TextField(
                  controller: _searchController,
                  textInputAction: TextInputAction.search,
                  onSubmitted: (_) => _submitSearch(),
                  style: const TextStyle(color: AppColors.black, fontSize: 14),
                  decoration: InputDecoration(
                    hintText: 'ابحث عن عطر، بخور، عناية، أو رمز SKU...',
                    hintStyle: const TextStyle(
                      color: AppColors.mutedText,
                      fontSize: 13,
                    ),
                    prefixIcon: const Icon(
                      Icons.search,
                      color: AppColors.metallicGold,
                    ),
                    suffixIcon: _searchController.text.isNotEmpty
                        ? IconButton(
                            icon: const Icon(Icons.clear, size: 18),
                            onPressed: () {
                              _searchController.clear();
                              _submitSearch();
                              setState(() {});
                            },
                          )
                        : null,
                  ),
                  onChanged: (_) => setState(() {}),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    FilterChip(
                      selected: catalogState.featuredOnly,
                      label: const Text('المنتجات المميزة'),
                      labelStyle: TextStyle(
                        color: catalogState.featuredOnly
                            ? AppColors.black
                            : AppColors.white,
                        fontWeight: FontWeight.w600,
                        fontSize: 12,
                      ),
                      backgroundColor: AppColors.charcoal,
                      selectedColor: AppColors.metallicGold,
                      checkmarkColor: AppColors.black,
                      side: const BorderSide(
                        color: AppColors.metallicGold,
                        width: 0.6,
                      ),
                      onSelected: (_) => ref
                          .read(catalogViewModelProvider.notifier)
                          .toggleFeaturedOnly(),
                    ),
                    const Spacer(),
                    if (catalogState.total > 0)
                      Text(
                        '${catalogState.total} منتج',
                        style: const TextStyle(
                          color: AppColors.lightGold,
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                  ],
                ),
              ],
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              color: AppColors.metallicGold,
              onRefresh: () =>
                  ref.read(catalogViewModelProvider.notifier).loadInitial(),
              child: _buildBody(catalogState, currency),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildBody(CatalogState state, AppCurrency currency) {
    if (state.isLoading && state.items.isEmpty) {
      return const Center(
        child: CircularProgressIndicator(color: AppColors.metallicGold),
      );
    }

    if (state.errorMessage != null && state.items.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(
                Icons.wifi_off,
                size: 44,
                color: AppColors.metallicGold,
              ),
              const SizedBox(height: 12),
              Text(
                state.errorMessage!,
                textAlign: TextAlign.center,
                style: const TextStyle(color: AppColors.black, fontSize: 14),
              ),
              const SizedBox(height: 16),
              SizedBox(
                width: 180,
                child: ElevatedButton(
                  onPressed: () =>
                      ref.read(catalogViewModelProvider.notifier).loadInitial(),
                  child: const Text('إعادة المحاولة'),
                ),
              ),
            ],
          ),
        ),
      );
    }

    if (state.items.isEmpty) {
      return const Center(
        child: Text(
          'لا توجد منتجات مطابقة لبحثك حالياً.',
          style: TextStyle(color: AppColors.mutedText, fontSize: 14),
        ),
      );
    }

    final screenWidth = MediaQuery.sizeOf(context).width;
    // عرض 3 منتجات في الصف الواحد على الجوال، وزيادة الأعمدة على الشاشات العريضة
    final crossAxisCount = screenWidth < 600 ? 3 : (screenWidth < 1000 ? 4 : 5);

    return GridView.builder(
      controller: _scrollController,
      padding: const EdgeInsets.all(8),
      gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: crossAxisCount,
        mainAxisSpacing: 8,
        crossAxisSpacing: 8,
        childAspectRatio: screenWidth < 600 ? 0.56 : 0.64,
      ),
      itemCount: state.items.length + (state.isLoadingMore ? 3 : 0),
      itemBuilder: (context, index) {
        if (index >= state.items.length) {
          return const Center(
            child: CircularProgressIndicator(
              color: AppColors.metallicGold,
              strokeWidth: 2,
            ),
          );
        }
        final product = state.items[index];
        return _ProductCard3Col(
          product: product,
          currency: currency,
          onTap: () => _openProductModalOrScreen(product),
          onAddToCart: () {
            ref.read(cartProvider.notifier).addItem(product);
            ScaffoldMessenger.of(context).hideCurrentSnackBar();
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text('تمت إضافة "${product.nameAr}" إلى السلة'),
                backgroundColor: AppColors.black,
                duration: const Duration(seconds: 1),
              ),
            );
          },
        );
      },
    );
  }
}

class FractionallyScaleModal extends StatelessWidget {
  final Widget child;
  const FractionallyScaleModal({super.key, required this.child});

  @override
  Widget build(BuildContext context) {
    final height = MediaQuery.sizeOf(context).height * 0.9;
    return Container(
      height: height,
      decoration: const BoxDecoration(
        color: AppColors.offWhite,
        borderRadius: BorderRadius.vertical(top: Radius.circular(18)),
      ),
      clipBehavior: Clip.antiAlias,
      child: child,
    );
  }
}

class _ProductCard3Col extends StatelessWidget {
  final ProductModel product;
  final AppCurrency currency;
  final VoidCallback? onTap;
  final VoidCallback? onAddToCart;

  const _ProductCard3Col({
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
    final oldPriceText = ApiConstants.formatPriceFromYer(
      product.basePrice,
      currency,
    );

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(10),
      child: Container(
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(
            color: product.isFeatured
                ? AppColors.metallicGold
                : AppColors.borderGray,
            width: product.isFeatured ? 1.0 : 0.7,
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: Stack(
                children: [
                  ClipRRect(
                    borderRadius: const BorderRadius.vertical(
                      top: Radius.circular(9),
                    ),
                    child: SizedBox.expand(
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
                                  size: 24,
                                ),
                              ),
                            )
                          : Container(
                              color: AppColors.offWhite,
                              child: const Icon(
                                Icons.spa_outlined,
                                color: AppColors.metallicGold,
                                size: 24,
                              ),
                            ),
                    ),
                  ),
                  if (product.hasDiscount)
                    Positioned(
                      top: 5,
                      right: 5,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 5,
                          vertical: 2,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.black,
                          borderRadius: BorderRadius.circular(5),
                          border: Border.all(
                            color: AppColors.metallicGold,
                            width: 0.6,
                          ),
                        ),
                        child: const Text(
                          'عرض',
                          style: TextStyle(
                            color: AppColors.metallicGold,
                            fontSize: 9,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(6, 6, 6, 6),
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
                      fontSize: 10.5,
                      height: 1.2,
                    ),
                  ),
                  const SizedBox(height: 3),
                  Text(
                    priceText,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: AppColors.black,
                      fontWeight: FontWeight.w800,
                      fontSize: 10.5,
                    ),
                  ),
                  if (product.hasDiscount)
                    Text(
                      oldPriceText,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: AppColors.mutedText,
                        fontSize: 9,
                        decoration: TextDecoration.lineThrough,
                      ),
                    ),
                  const SizedBox(height: 5),
                  SizedBox(
                    height: 26,
                    width: double.infinity,
                    child: ElevatedButton(
                      style: ElevatedButton.styleFrom(
                        padding: EdgeInsets.zero,
                        minimumSize: const Size(double.infinity, 26),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(6),
                          side: const BorderSide(
                            color: AppColors.metallicGold,
                            width: 0.6,
                          ),
                        ),
                      ),
                      onPressed: product.isInStock ? onAddToCart : null,
                      child: Text(
                        product.isInStock ? 'أضف' : 'نفد',
                        style: const TextStyle(fontSize: 10),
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
