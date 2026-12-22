import 'dart:convert';

import 'package:dio/dio.dart';

import '../../../core/constants/api_constants.dart';
import 'store_read.dart';
import '../../../core/sync/store_layout.dart';

class StorefrontBundle {
  final Map<String, dynamic> settings;
  final List<Map<String, dynamic>> sections;
  final List<Map<String, dynamic>> banners;
  final List<Map<String, dynamic>> categories;
  final List<Map<String, dynamic>> brands;
  final List<Map<String, dynamic>> policies;

  bool get isEmpty =>
      settings.isEmpty &&
      sections.isEmpty &&
      banners.isEmpty &&
      categories.isEmpty &&
      brands.isEmpty &&
      policies.isEmpty;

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

  final bool direct;
  StorefrontRepository(this._dio, {this.direct = false});

  Map<String, dynamic> _normalize(Map raw) {
    final r = Map<String, dynamic>.from(raw);
    r['visible'] ??= r['is_visible'] ?? r['is_active'] ?? true;
    if (r['visible'] == 'false' || r['visible'] == 0) r['visible'] = false;
    r['title_ar'] ??= r['title'];
    r['tags'] ??= r['tag_slug'];
    return r;
  }

  Map<String, dynamic> _settings(Map raw) {
    final settings = Map<String, dynamic>.from(raw);
    final social = _decode(
      settings['social_links'] ?? settings['contacts_and_social'],
    );
    final links = <String, dynamic>{
      if (social is Map) ...Map<String, dynamic>.from(social),
      if (social is List) 'items': social,
    };
    final prefs = Map<String, dynamic>.from(
      _decode(links['__storefront']) ?? {},
    );
    for (final kind in ['brand', 'category']) {
      final name = kind == 'brand' ? 'brands' : 'categories';
      final box = prefs[name] ?? settings['${name}_container'];
      final layout = resolveLayout([
        box,
        {
          'mode': prefs['${kind}_mode'],
          'direction': prefs['${kind}_direction'],
        },
        settings,
      ]);
      prefs['${kind}_mode'] = layout.mode;
      prefs['${kind}_direction'] = layout.direction;
      if (box is! Map) continue;
      final values = _normalize(box);
      const fields = {
        'visible': 'visible',
        'heading': 'title',
        'title': 'title_color',
        'font': 'font_family',
        'bg': 'bg_color',
      };
      fields.forEach((suffix, key) {
        if (values[key] != null) prefs['${kind}_$suffix'] = values[key];
      });
    }
    if (settings.isEmpty) return settings;
    links['__storefront'] = prefs;
    settings['social_links'] = links;
    return settings;
  }

  Future<StorefrontBundle> _readDatabase(CancelToken? cancelToken) async {
    const tables = [
      'store_settings',
      'home_sections',
      'categories',
      'brands',
      'banners',
      'policies',
    ];

    final entries = await Future.wait(
      tables.map((table) async {
        final result = await _dio.get(
          '$storeReadUrl/rest/v1/$table',
          cancelToken: cancelToken,
          options: storeReadOptions(headers: {'apikey': storeReadKey}),
          queryParameters: {
            'select': '*',
            if (table == 'store_settings')
              'limit': 1
            else
              'is_active': 'eq.true',
            'order': table == 'store_settings'
                ? 'updated_at.desc.nullslast,id.asc'
                : 'sort_order.asc,id.asc',
          },
        );
        return MapEntry(table, result.data);
      }),
    );
    return _bundle(Map.fromEntries(entries));
  }

  dynamic _decode(dynamic raw) => raw is String ? jsonDecode(raw) : raw;

  List<Map<String, dynamic>> _rows(dynamic value) {
    final rows = (_decode(value ?? []) as List)
        .map((row) => _normalize(row as Map))
        .where(
          (row) =>
              row['is_active'] != false &&
              row['visible'] != false &&
              row['visible'] != 'false',
        )
        .toList();
    int order(Map row) => int.tryParse('${row['sort_order']}') ?? 2147483647;
    final positions = rows.asMap().map((i, row) => MapEntry(row, i));
    rows.sort(
      (a, b) => order(a) == order(b)
          ? positions[a]!.compareTo(positions[b]!)
          : order(a).compareTo(order(b)),
    );
    return rows;
  }

  Future<StorefrontBundle> loadBundle({CancelToken? cancelToken}) async {
    if (direct) return _readDatabase(cancelToken);
    final base = ApiConstants.baseUrl.trim().replaceAll(RegExp(r'/+$'), '');
    final res = await _dio.get<dynamic>(
      '$base/api/storefront',
      cancelToken: cancelToken,
      options: storeReadOptions(headers: const {'Accept': 'application/json'}),
    );
    final root = _decode(res.data) as Map;
    if (root['ok'] == false) {
      throw StateError(root['error']?.toString() ?? 'فشل تحميل المتجر');
    }
    final payload = _decode(root['data'] ?? root) as Map;
    return _bundle(payload);
  }

  StorefrontBundle _bundle(Map payload) {
    final settings = _decode(payload['settings'] ?? payload['store_settings']);
    final normalized = _settings(
      (settings is List ? settings.firstOrNull ?? {} : settings ?? {}) as Map,
    );
    ApiConstants.updateShipping(normalized);
    final sections = _rows(
      mergeSections(Map<String, dynamic>.from(payload), normalized),
    );
    return StorefrontBundle(
      settings: normalized,
      sections: sections,
      banners: _rows(payload['banners']),
      categories: _rows(payload['categories']),
      brands: _rows(payload['brands']),
      policies: _rows(payload['policies'] ?? []),
    );
  }
}
