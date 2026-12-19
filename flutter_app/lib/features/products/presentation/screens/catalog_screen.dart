import 'product_card.dart';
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

  final Map<String, dynamic> controls;
  final bool english;
  const CatalogScreen({
    super.key,
    this.onOpenCart,
    this.onOpenProduct,
    this.controls = const {},
    this.english = false,
  });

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
              child: _buildBody(catalogState),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildBody(CatalogState state) {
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

    return GridView.builder(
      controller: _scrollController,
      padding: const EdgeInsets.all(10),
      gridDelegate: StoreProductCard.grid,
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
        return StoreProductCard(
          product: product,
          controls: widget.controls,
          english: widget.english,
          onDetails: () => _openProductModalOrScreen(product),
          onCheckout: widget.onOpenCart,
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
