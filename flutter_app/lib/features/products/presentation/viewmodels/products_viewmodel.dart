import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/constants/api_constants.dart';
import '../../../../core/network/dio_client.dart';
import '../../data/product_model.dart';
import '../../data/product_repository.dart';

final dioProvider = Provider<Dio>((ref) => DioClient.create());

final productRepositoryProvider = Provider<ProductRepository>(
  (ref) => ProductRepository(ref.watch(dioProvider)),
);

class CurrencyNotifier extends Notifier<AppCurrency> {
  @override
  AppCurrency build() => AppCurrency.yer;

  void setCurrency(AppCurrency currency) {
    state = currency;
  }
}

final currencyProvider = NotifierProvider<CurrencyNotifier, AppCurrency>(
  CurrencyNotifier.new,
);

class CartItem {
  final ProductModel product;
  final int quantity;

  const CartItem({required this.product, required this.quantity});

  double get lineTotalYer => product.effectivePrice * quantity;

  CartItem copyWith({ProductModel? product, int? quantity}) {
    return CartItem(
      product: product ?? this.product,
      quantity: quantity ?? this.quantity,
    );
  }
}

class CartNotifier extends Notifier<List<CartItem>> {
  @override
  List<CartItem> build() => const [];

  void addItem(ProductModel product, {int quantity = 1}) {
    if (quantity <= 0 || !product.isInStock || product.variants.isNotEmpty) {
      return;
    }
    final idx = state.indexWhere((e) => e.product.cartKey == product.cartKey);
    if (idx >= 0) {
      final current = state[idx];
      final maxQty = product.quantityLimit;
      final nextQty = (current.quantity + quantity).clamp(1, maxQty);
      final updated = [...state];
      updated[idx] = current.copyWith(product: product, quantity: nextQty);
      state = updated;
    } else {
      state = [
        ...state,
        CartItem(
          product: product,
          quantity: quantity.clamp(1, product.quantityLimit),
        ),
      ];
    }
  }

  void updateQuantity(String productId, int quantity) {
    if (quantity <= 0) {
      removeItem(productId);
      return;
    }
    state = [
      for (final item in state)
        if (item.product.cartKey == productId)
          item.copyWith(quantity: quantity.clamp(1, item.product.quantityLimit))
        else
          item,
    ];
  }

  void removeItem(String productId) {
    state = state.where((e) => e.product.cartKey != productId).toList();
  }

  void clear() {
    state = const [];
  }

  int get totalCount => state.fold(0, (sum, item) => sum + item.quantity);

  double get subtotalYer =>
      state.fold(0.0, (sum, item) => sum + item.lineTotalYer);
}

final cartProvider = NotifierProvider<CartNotifier, List<CartItem>>(
  CartNotifier.new,
);

class CatalogState {
  final List<ProductModel> items;
  final int page;
  final int total;
  final String searchQuery;
  final bool featuredOnly;
  final bool isLoading;
  final bool isLoadingMore;
  final String? errorMessage;

  const CatalogState({
    this.items = const [],
    this.page = 1,
    this.total = 0,
    this.searchQuery = '',
    this.featuredOnly = false,
    this.isLoading = false,
    this.isLoadingMore = false,
    this.errorMessage,
  });

  bool get hasMore => items.length < total;

  CatalogState copyWith({
    List<ProductModel>? items,
    int? page,
    int? total,
    String? searchQuery,
    bool? featuredOnly,
    bool? isLoading,
    bool? isLoadingMore,
    String? errorMessage,
    bool clearError = false,
  }) {
    return CatalogState(
      items: items ?? this.items,
      page: page ?? this.page,
      total: total ?? this.total,
      searchQuery: searchQuery ?? this.searchQuery,
      featuredOnly: featuredOnly ?? this.featuredOnly,
      isLoading: isLoading ?? this.isLoading,
      isLoadingMore: isLoadingMore ?? this.isLoadingMore,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class CatalogViewModel extends Notifier<CatalogState> {
  late final ProductRepository _repository;

  @override
  CatalogState build() {
    _repository = ref.watch(productRepositoryProvider);
    Future.microtask(loadInitial);
    return const CatalogState(isLoading: true);
  }

  Future<void> loadInitial({String? search, bool? featuredOnly}) async {
    final nextSearch = search ?? state.searchQuery;
    final nextFeatured = featuredOnly ?? state.featuredOnly;

    state = state.copyWith(
      searchQuery: nextSearch,
      featuredOnly: nextFeatured,
      isLoading: true,
      clearError: true,
      page: 1,
    );

    try {
      final result = await _repository.getProducts(
        page: 1,
        limit: 16,
        search: nextSearch,
        featuredOnly: nextFeatured,
      );
      state = state.copyWith(
        items: result.items,
        page: result.page,
        total: result.total,
        isLoading: false,
      );
    } on DioException catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: e.message ?? 'تعذر تحميل المنتجات',
      );
    } catch (_) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'حدث خطأ غير متوقع أثناء تحميل المنتجات',
      );
    }
  }

  Future<void> loadMore() async {
    if (state.isLoading || state.isLoadingMore || !state.hasMore) return;

    final nextPage = state.page + 1;
    state = state.copyWith(isLoadingMore: true, clearError: true);

    try {
      final result = await _repository.getProducts(
        page: nextPage,
        limit: 16,
        search: state.searchQuery,
        featuredOnly: state.featuredOnly,
      );

      final existingIds = state.items.map((e) => e.id).toSet();
      final merged = [
        ...state.items,
        ...result.items.where((item) => !existingIds.contains(item.id)),
      ];

      state = state.copyWith(
        items: merged,
        page: result.page,
        total: result.total,
        isLoadingMore: false,
      );
    } catch (_) {
      state = state.copyWith(isLoadingMore: false);
    }
  }

  void toggleFeaturedOnly() {
    loadInitial(featuredOnly: !state.featuredOnly);
  }
}

final catalogViewModelProvider =
    NotifierProvider<CatalogViewModel, CatalogState>(CatalogViewModel.new);

final productDetailsProvider = FutureProvider.family<ProductModel, String>((
  ref,
  slug,
) async {
  final repo = ref.watch(productRepositoryProvider);
  return repo.getProductBySlug(slug);
});
