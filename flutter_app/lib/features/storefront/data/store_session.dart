import 'dart:async';
import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../products/presentation/viewmodels/products_viewmodel.dart';
import 'store_catalog.dart';
import 'store_listing.dart';
import 'store_read.dart';
import 'storefront_repository.dart';

final storeSessionProvider =
    Provider.family<StoreSession, StorefrontRepository?>((ref, repository) {
      final dio = ref.watch(dioProvider);
      final session = StoreSession(
        repository ?? StorefrontRepository(dio, direct: true),
        dio,
      );
      session.bundle.addListener(() {
        final settings = session.bundle.value?.settings;
        if (ref.mounted && settings != null) {
          ref.read(currencyProvider.notifier).applySettings(settings);
        }
      });
      ref.onDispose(session.dispose);
      return session;
    });

// Scoped to the ProviderContainer, independent of individual routes.
class StoreSession extends ChangeNotifier {
  StoreSession(this.repository, this.dio);
  final StorefrontRepository repository;
  final Dio dio;
  final bundle = ValueNotifier<StorefrontBundle?>(null);
  List<StoreRow>? _rows;
  List<StoreRow>? get rows => _rows;
  ProductIndex index = ProductIndex();

  void _publish(List<StoreRow> next) {
    index = ProductIndex();
    _rows = next;
  }

  static const _key = 'ofra.public.home.v1.$storeReadUrl';
  bool _started = false;
  bool _savedPreview = false;

  // Only cache public storefront data. A preview is never a complete listing.
  Future<void> warm() async {
    if (_started || !repository.direct) return;
    _started = true;
    startListing();
    try {
      final prefs = await SharedPreferences.getInstance();
      if (_token.isCancelled) return;
      final raw = prefs.getString(_key);
      if (raw == null) return;
      final data = jsonDecode(raw) as StoreRow;
      final age = DateTime.now().difference(
        DateTime.parse(data['at'] as String),
      );
      if (age.isNegative || age > const Duration(days: 2)) return;
      List<StoreRow> list(String key) =>
          (data[key] as List).cast<StoreRow>().toList();
      final cached = StorefrontBundle(
        settings: data['settings'] as StoreRow,
        sections: list('sections'),
        categories: list('categories'),
        brands: list('brands'),
        banners: list('banners'),
        policies: list('policies'),
      );
      final products = list('rows');
      if (rows == null && products.isNotEmpty) {
        _savedPreview = true;
        _publish(products);
        notifyListeners();
      }
      if (bundle.value == null && !cached.isEmpty) bundle.value = cached;
    } catch (_) {
      // Private browsing, storage quotas and old snapshots must not block startup.
    }
  }

  Future<void> _savePreview() async {
    if (!repository.direct || _bundleAt == null || _savedPreview) return;
    final current = bundle.value;
    final products = rows;
    if (current == null || products == null || products.isEmpty) return;
    try {
      final sample = <String, StoreRow>{};
      for (final row in products.take(48)) {
        sample[rowId(row)] = row;
      }
      // Include items for sections that do not occur on the newest page.
      if (products.length > 48) {
        for (final section in current.sections.take(16)) {
          final matches = current.selectProducts(
            products,
            'section',
            section,
            index: index,
          );
          for (final row in matches.take(8)) {
            sample[rowId(row)] = row;
          }
        }
      }
      final raw = jsonEncode({
        'at': DateTime.now().toIso8601String(),
        'settings': current.settings,
        'sections': current.sections,
        'categories': current.categories,
        'brands': current.brands,
        'banners': current.banners,
        'policies': current.policies,
        'rows': [
          for (final row in sample.values.take(144))
            {...row}
              ..remove('description_ar')
              ..remove('short_description_ar'),
        ],
      });
      if (raw.length > 450000) return;
      final prefs = await SharedPreferences.getInstance();
      if (!_token.isCancelled) await prefs.setString(_key, raw);
    } catch (_) {
      // A failed disk write must not invalidate a successful network response.
    }
  }

  Object? listingError;
  Object? bundleError;
  DateTime? _bundleAt, _rowsAt;
  Future<void>? _bundleFlight, _listingFlight;
  final _token = CancelToken();

  static const lifetime = Duration(minutes: 5);
  bool _stale(DateTime? at) =>
      at == null || DateTime.now().difference(at) >= lifetime;
  bool get stale => _stale(_bundleAt) || (rows != null && _stale(_rowsAt));
  bool get loadingRows => _listingFlight != null;
  bool get busy => _bundleFlight != null || loadingRows;

  Future<void> refresh({bool force = false}) async {
    await Future.wait([
      if (force || _stale(_bundleAt)) _bundleFlight ??= _loadBundle(),
      if ((rows != null || loadingRows || listingError != null) &&
          (force || _stale(_rowsAt)))
        ensureRows(refresh: true),
    ]);
  }

  Future<void> _loadBundle() async {
    try {
      final next = await repository.loadBundle(cancelToken: _token);
      if (_token.isCancelled) return;
      final previous = bundle.value;
      if (previous != null &&
          (next.isEmpty ||
              (previous.sections.isNotEmpty && next.sections.isEmpty))) {
        throw StateError('لم تصل بيانات واجهة المتجر');
      }
      bundleError = null;
      _bundleAt = DateTime.now();
      bundle.value = next;
      if (_rowsAt != null || rows?.length == 48) unawaited(_savePreview());
    } catch (error) {
      bundleError = error;
    } finally {
      _bundleFlight = null;
    }
  }

  void startListing() {
    if (rows == null && listingError == null && !loadingRows) {
      ensureRows();
    }
  }

  Future<void> ensureRows({bool refresh = false}) {
    if (_listingFlight != null) return _listingFlight!;
    if (!refresh && (rows != null || listingError != null)) {
      return Future.value();
    }
    return _listingFlight ??= _loadRows();
  }

  Future<void> _loadRows() async {
    final replacing = rows?.isNotEmpty ?? false;
    try {
      final result = await loadStoreRows(
        dio,
        _token,
        replacing: replacing,
        syncLinks: repository.direct,
        preview: replacing
            ? null
            : (items) {
                if (_token.isCancelled || items.isEmpty) return;
                if (_savedPreview && items.length < rows!.length) return;
                _savedPreview = false;
                _publish(items);
                if (items.length == 48) unawaited(_savePreview());
                notifyListeners();
              },
      );
      if (_token.isCancelled) return;
      if (replacing && result.isEmpty) {
        throw StateError('لم تصل بيانات المنتجات');
      }
      _savedPreview = false;
      _publish(result);
      _rowsAt = DateTime.now();
      listingError = null;
      unawaited(_savePreview());
    } catch (error) {
      listingError = error;
    } finally {
      _listingFlight = null;
      if (!_token.isCancelled) notifyListeners();
    }
  }

  Future<List<StoreRow>> products() async {
    if (rows == null || _rowsAt == null) await ensureRows(refresh: true);
    return rows ?? (throw (listingError ?? StateError('تعذر تحميل المنتجات')));
  }

  @override
  void dispose() {
    _token.cancel();
    bundle.dispose();
    super.dispose();
  }
}
