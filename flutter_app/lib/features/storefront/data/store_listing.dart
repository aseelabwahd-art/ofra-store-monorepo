import 'package:dio/dio.dart';

import '../../../core/constants/api_constants.dart';
import 'store_catalog.dart';
import 'store_read.dart';

Future<List<StoreRow>> loadStoreRows(
  Dio dio,
  CancelToken token, {
  String search = '',
  void Function(List<StoreRow>)? preview,
  bool replacing = false,
  bool syncLinks = false,
}) async {
  const limit = 50;
  final items = <StoreRow>[];
  final seen = <String>{};
  Future<Map> fetch(int page) async {
    final response = await dio.get(
      ApiConstants.productsEndpoint,
      cancelToken: token,
      options: storeReadOptions(),
      queryParameters: {
        'page': page,
        'limit': limit,
        if (search.isNotEmpty) 'search': search,
      },
    );
    final data = response.data as Map;
    if (data['ok'] != true) {
      throw StateError(data['error']?.toString() ?? 'تعذر تحميل المنتجات');
    }
    return data;
  }

  bool missingFields(StoreRow r) =>
      r['id'] != null &&
      (syncLinks || r['home_section_ids'] == null || r['tags'] == null);
  int? total;
  var page = 1;
  var batch = 1;
  while (true) {
    if (token.isCancelled) throw token.cancelError!;
    // Parallelize only when the server honors the page size and reports a total.
    final pages = await Future.wait([
      for (var i = 0; i < batch; i++) fetch(page + i),
    ]);
    final before = seen.length;
    for (final data in pages) {
      total ??= int.tryParse('${data['total']}');
      for (final row in (data['items'] as List).cast<StoreRow>()) {
        final id = rowId(row);
        if (id.isEmpty || !seen.add(id)) continue;
        if (row['is_active'] != false) items.add({...row});
      }
    }
    if (replacing &&
        seen.length == before &&
        total != null &&
        seen.length < total) {
      throw StateError('لم يكتمل تحميل صفحات المنتجات');
    }
    final full = (pages.last['items'] as List).length == limit;
    if (seen.length == before ||
        (total != null && seen.length >= total) ||
        (total == null && !full)) {
      break;
    }
    if (page == 1 && items.isNotEmpty && preview != null) {
      preview([
        for (final row in items) {...row},
      ]);
    }
    page += batch;
    if (page > (total ?? 1000)) throw StateError('تعذر إكمال الصفحات');
    batch = full && total != null
        ? ((total - seen.length) / limit).ceil().clamp(1, 3)
        : 1;
  }

  if (search.isEmpty) {
    final incomplete = items.where(missingFields).toList();
    if (incomplete.isNotEmpty) {
      // Never mutate rows already visible to widgets.
      preview?.call([
        for (final row in items) {...row},
      ]);
      final complete = await _attachSectionFields(
        dio,
        incomplete,
        token,
        onFirstBatch: preview == null
            ? null
            : () {
                preview([
                  for (final row in items) {...row},
                ]);
              },
      );
      if (!complete && replacing) throw StateError('تعذر تحديث روابط المنتجات');
    }
  }
  return items;
}

Future<bool> _attachSectionFields(
  Dio dio,
  List<StoreRow> rows,
  CancelToken token, {
  void Function()? onFirstBatch,
}) async {
  const url = storeReadUrl;
  const key = storeReadKey;
  if (url.isEmpty || key.isEmpty) return false;
  final byId = {for (final r in rows) rowId(r): r};
  final received = <String>{};
  var next = 0;
  var stopped = false;
  Future<void> worker() async {
    while (!stopped && !token.isCancelled && next < rows.length) {
      final ids = rows.skip(next).take(30).map(rowId).join(',');
      next += 30;
      try {
        final response = await dio.get<List<dynamic>>(
          '$url/rest/v1/products',
          cancelToken: token,
          options: storeReadOptions(
            headers: {
              'apikey': key,
              if (!key.startsWith('sb_publishable_'))
                'Authorization': 'Bearer $key',
            },
          ),
          queryParameters: {
            'select': 'id,category_id,brand_id,variants,badge_text,tags,home_section_ids,sales_count,views_count,created_at,manage_stock,tag_slug',
            'is_active': 'not.is.false',
            'id': 'in.($ids)',
          },
        );
        for (final item
            in response.data?.whereType<StoreRow>() ?? const <StoreRow>[]) {
          final row = byId[rowId(item)];
          if (row == null || item['is_active'] == false) continue;
          received.add(rowId(item));
          for (final entry in item.entries) {
            if (entry.value == null || entry.value == '') continue;
            if (entry.key == 'home_section_ids' &&
                entry.value is List &&
                row[entry.key] is List) {
              row[entry.key] = {
                ...row[entry.key] as List,
                ...entry.value as List,
              }.toList();
            } else {
              row[entry.key] = entry.value;
            }
          }
        }
        if (received.isNotEmpty && received.length < byId.length) {
          onFirstBatch?.call();
          onFirstBatch = null;
        }
      } on DioException catch (error) {
        // Optional data must not block the listing or repeat a failed query.
        if (error.type == DioExceptionType.cancel) rethrow;
        stopped = true;
      }
    }
  }

  await Future.wait([worker(), worker(), worker()]);
  return !stopped && received.length == byId.length;
}
