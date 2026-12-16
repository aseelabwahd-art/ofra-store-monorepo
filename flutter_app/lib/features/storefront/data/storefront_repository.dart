import 'package:dio/dio.dart';

class StorefrontBundle {
  final Map<String, dynamic> settings;
  final List<Map<String, dynamic>> sections;
  final List<Map<String, dynamic>> banners;
  final List<Map<String, dynamic>> categories;
  final List<Map<String, dynamic>> brands;
  final List<Map<String, dynamic>> policies;

  const StorefrontBundle({
    this.settings = const {},
    this.sections = const [],
    this.banners = const [],
    this.categories = const [],
    this.brands = const [],
    this.policies = const [],
  });
}

class StorefrontRepository {
  final Dio _dio;

  StorefrontRepository(this._dio);

  static const String _supabaseUrl = String.fromEnvironment('SUPABASE_URL');
  static const String _supabaseAnonKey =
      String.fromEnvironment('SUPABASE_ANON_KEY');

  bool get isConfigured =>
      _supabaseUrl.trim().isNotEmpty && _supabaseAnonKey.trim().isNotEmpty;

  Future<List<Map<String, dynamic>>> _fetchTable(String query) async {
    if (!isConfigured) return const [];
    final base = _supabaseUrl.trim().replaceAll(RegExp(r'/+$'), '');
    final key = _supabaseAnonKey.trim();

    try {
      final res = await _dio.get<dynamic>(
        '$base/rest/v1/$query',
        options: Options(
          headers: {
            'apikey': key,
            'Authorization': 'Bearer $key',
            'Accept': 'application/json',
            'Cache-Control': 'no-cache',
          },
        ),
      );
      final data = res.data;
      if (data is List) {
        return data
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
      }
      return const [];
    } catch (_) {
      return const [];
    }
  }

  Future<StorefrontBundle> loadBundle() async {
    if (!isConfigured) return const StorefrontBundle();

    final results = await Future.wait([
      _fetchTable(
        'store_settings?select=*&order=updated_at.desc.nullslast&limit=1',
      ),
      _fetchTable(
        'home_sections?select=*&is_active=eq.true&order=sort_order.asc.nullslast',
      ),
      _fetchTable(
        'banners?select=*&is_active=eq.true&order=sort_order.asc.nullslast',
      ),
      _fetchTable(
        'categories?select=*&is_active=eq.true&order=sort_order.asc.nullslast',
      ),
      _fetchTable(
        'brands?select=*&is_active=eq.true&order=sort_order.asc.nullslast',
      ),
      _fetchTable(
        'policies?select=*&is_active=eq.true&order=sort_order.asc.nullslast',
      ),
    ]);

    return StorefrontBundle(
      settings: results[0].isNotEmpty ? results[0].first : const {},
      sections: results[1],
      banners: results[2],
      categories: results[3],
      brands: results[4],
      policies: results[5],
    );
  }
}
