import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:ofra_store_app/features/products/data/product_model.dart';
import 'package:ofra_store_app/features/products/data/product_repository.dart';
import 'package:ofra_store_app/features/products/presentation/viewmodels/products_viewmodel.dart';

class _Repository extends Fake implements ProductRepository {
  final requests = <Completer<ProductsPageResult>>[];
  final pages = <int>[];

  @override
  Future<ProductsPageResult> getProducts({
    int page = 1,
    int limit = 16,
    String search = '',
    bool featuredOnly = false,
  }) {
    pages.add(page);
    final request = Completer<ProductsPageResult>();
    requests.add(request);
    return request.future;
  }

  void finish(int index, String id) {
    requests[index].complete(
      ProductsPageResult(
        items: [
          ProductModel.fromJson({'id': id}),
        ],
        page: pages[index],
        limit: 16,
        total: 50,
      ),
    );
  }
}

void main() {
  test(
    'refresh supersedes pagination and preserves the page on failure',
    () async {
      final repo = _Repository();
      final container = ProviderContainer(
        overrides: [productRepositoryProvider.overrideWithValue(repo)],
      );
      addTearDown(container.dispose);
      final model = container.read(catalogViewModelProvider.notifier);
      CatalogState current() => container.read(catalogViewModelProvider);
      await Future<void>.delayed(Duration.zero);
      repo.finish(0, 'first');
      await Future<void>.delayed(Duration.zero);
      final second = model.loadMore();
      repo.finish(1, 'second');
      await second;

      final stale = model.loadMore();
      final refresh = model.loadInitial();
      expect(current().isLoadingMore, isFalse);
      expect(current().isLoading, isFalse);
      await model.loadMore();
      expect(repo.pages, [1, 2, 3, 1]);
      repo.requests.last.completeError(Exception('offline'));
      await refresh;
      repo.finish(2, 'stale');
      await stale;
      expect(current().items.map((item) => item.id), ['first', 'second']);
      expect(current().page, 2);
      expect(current().errorMessage, isNull);

      final retry = model.loadMore();
      expect(repo.pages.last, 3);
      repo.finish(4, 'third');
      await retry;
      expect(current().items.last.id, 'third');
    },
  );

  test(
    'empty refresh preserves results but a new search may be empty',
    () async {
      final repo = _Repository();
      final container = ProviderContainer(
        overrides: [productRepositoryProvider.overrideWithValue(repo)],
      );
      addTearDown(container.dispose);
      final model = container.read(catalogViewModelProvider.notifier);
      await Future<void>.delayed(Duration.zero);
      repo.finish(0, 'saved');
      await Future<void>.delayed(Duration.zero);
      for (final query in ['', 'missing']) {
        final refresh = model.loadInitial(search: query);
        repo.requests.last.complete(
          const ProductsPageResult(items: [], page: 1, limit: 16, total: 0),
        );
        await refresh;
        expect(
          container.read(catalogViewModelProvider).items,
          hasLength(query.isEmpty ? 1 : 0),
        );
      }
    },
  );

  test('explicit zero stock overrides inherited stock', () {
    final product = ProductModel.fromJson({
      'stock_quantity': 4,
      'variants': [
        {'name': 'Small', 'stock': 0},
        {'name': 'Large'},
      ],
    });
    expect(product.isInStock, isTrue);
    expect(product.variants.first.isInStock, isFalse);
    expect(product.variants.first.quantityLimit, 0);
    expect(product.variants.last.quantityLimit, 4);
  });
}
