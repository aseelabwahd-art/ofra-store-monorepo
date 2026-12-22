import 'dart:math';

import 'product_model.dart';

/// Stable for an open product, varied across the catalog. Reserve the last two
/// places for discovery, even when one brand has many close matches.
List<ProductModel> productSuggestions<T>(
  String currentId,
  Iterable<T> candidates, {
  required String Function(T) idOf,
  required ProductModel Function(T) toProduct,
  int Function(T)? relevance,
}) {
  final seen = {currentId, ''};
  final pool = candidates.where((row) => seen.add(idOf(row))).toList();
  pool.shuffle(Random(currentId.hashCode));
  final groups = <int, List<T>>{};
  if (relevance != null) {
    for (final row in pool) {
      final score = relevance(row);
      if (score > 0) (groups[score] ??= []).add(row);
    }
  }
  final results = <ProductModel>[];
  final checked = <String>{};
  void pick(Iterable<T> rows, int limit) {
    for (final row in rows) {
      if (results.length >= limit) break;
      if (!checked.add(idOf(row))) continue;
      final product = toProduct(row);
      if (product.isInStock) results.add(product);
    }
  }

  final scores = groups.keys.toList()..sort((a, b) => b.compareTo(a));
  pick(scores.expand((score) => groups[score]!), 4);
  pick(pool, 6);
  return results;
}
