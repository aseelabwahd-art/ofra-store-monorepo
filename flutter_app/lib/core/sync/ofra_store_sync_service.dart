import 'dart:convert';

import '../network/dio_client.dart';
import 'store_layout.dart';

typedef JsonMap = Map<String, dynamic>;
typedef JsonList = List<JsonMap>;

class OfraStoreSyncService {
  final String supabaseUrl;
  final String anonKey;
  final String bucket;

  OfraStoreSyncService({
    required this.supabaseUrl,
    required this.anonKey,
    this.bucket = 'store-media',
  });

  String get _baseUrl => supabaseUrl.replaceAll(RegExp(r'/+$'), '');

  Map<String, String> _headers([Map<String, String>? extra]) => {
    'apikey': anonKey,
    if (!anonKey.startsWith('sb_publishable_'))
      'Authorization': 'Bearer $anonKey',
    'Accept': 'application/json',
    ...?extra,
  };

  Future<JsonList> fetchList(
    String query, {
    Map<String, String>? headers,
  }) async {
    final uri = Uri.parse('$_baseUrl/rest/v1/$query');
    final res = await DioClient.send(uri, headers: _headers(headers));
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw Exception('Supabase fetch error (${res.statusCode}): ${res.body}');
    }
    final decoded = jsonDecode(res.body);
    if (decoded is List) {
      return decoded.map((e) => Map<String, dynamic>.from(e as Map)).toList();
    }
    return <JsonMap>[];
  }

  Future<JsonMap> loadStoreBundle() async {
    final results = await Future.wait([
      fetchList(
        'store_settings?select=*&order=updated_at.desc.nullslast&limit=1',
      ),
      fetchList(
        'home_sections?select=*&is_active=eq.true&order=sort_order.asc.nullslast',
      ),
      fetchList(
        'banners?select=*&is_active=eq.true&order=sort_order.asc.nullslast',
      ),
      fetchList(
        'categories?select=*&is_active=eq.true&order=sort_order.asc.nullslast',
      ),
      fetchList(
        'brands?select=*&is_active=eq.true&order=sort_order.asc.nullslast',
      ),
      fetchList(
        'policies?select=*&is_active=eq.true&show_in_footer=eq.true&order=sort_order.asc.nullslast',
      ),
    ]);

    final settings = results.first.firstOrNull ?? <String, dynamic>{};
    final sections = mergeSections({'home_sections': results[1]}, settings);
    return <String, dynamic>{
      'settings': settings,
      'sections': sections,
      'home_sections': sections,
      'banners': results[2],
      'categories': results[3],
      'brands': results[4],
      'policies': results[5],
    };
  }

  Future<JsonList> fetchProducts({
    int page = 1,
    int limit = 20,
    String search = '',
    String? categoryId,
    String? brandId,
  }) async {
    final safePage = page < 1 ? 1 : page;
    final from = (safePage - 1) * limit;
    final to = from + limit - 1;

    final buffer = StringBuffer(
      'products?select=*&is_active=eq.true&order=sku.asc.nullslast,name_ar.asc.nullslast',
    );
    final cleanSearch = search.trim().replaceAll(RegExp(r'[%*,()]'), '');
    if (cleanSearch.isNotEmpty) {
      final encodedSearch = Uri.encodeComponent(cleanSearch);
      buffer.write(
        '&or=(name_ar.ilike.*$encodedSearch*,sku.ilike.*$encodedSearch*)',
      );
    }
    if (categoryId != null && categoryId.isNotEmpty) {
      buffer.write('&category_id=eq.${Uri.encodeComponent(categoryId)}');
    }
    if (brandId != null && brandId.isNotEmpty) {
      buffer.write('&brand_id=eq.${Uri.encodeComponent(brandId)}');
    }

    return fetchList(buffer.toString(), headers: {'Range': '$from-$to'});
  }
}
