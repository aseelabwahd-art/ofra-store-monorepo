import 'package:dio/dio.dart';

import '../../../core/constants/api_constants.dart';
import 'product_model.dart';

class ProductRepository {
  final Dio _dio;

  ProductRepository(this._dio);

  Future<ProductsPageResult> getProducts({
    int page = 1,
    int limit = 16,
    String search = '',
    bool featuredOnly = false,
  }) async {
    final queryParams = <String, dynamic>{'page': page, 'limit': limit};
    if (search.trim().isNotEmpty) {
      queryParams['search'] = search.trim();
    }
    if (featuredOnly) {
      queryParams['featured'] = 'true';
    }

    final response = await _dio.get(
      ApiConstants.productsEndpoint,
      queryParameters: queryParams,
    );

    final data = response.data as Map<String, dynamic>;
    if (data['ok'] != true) {
      throw Exception(data['error'] ?? 'فشل جلب المنتجات');
    }

    final rawList = (data['items'] as List?) ?? const [];
    final items = rawList
        .whereType()
        .map((e) => ProductModel.fromJson(Map<String, dynamic>.from(e)))
        .toList();

    return ProductsPageResult(
      items: items,
      page: (data['page'] as num?)?.toInt() ?? page,
      limit: (data['limit'] as num?)?.toInt() ?? limit,
      total: (data['total'] as num?)?.toInt() ?? items.length,
    );
  }

  Future<ProductModel> getProductBySlug(String slug) async {
    final encodedSlug = Uri.encodeComponent(slug);
    final response = await _dio.get(
      '${ApiConstants.productsEndpoint}/$encodedSlug',
    );
    final data = response.data as Map<String, dynamic>;

    if (data['ok'] != true || data['product'] is! Map<String, dynamic>) {
      throw Exception(data['error'] ?? 'تعذر جلب تفاصيل المنتج');
    }

    return ProductModel.fromJson(data['product'] as Map<String, dynamic>);
  }
}
