import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../products/presentation/viewmodels/products_viewmodel.dart';
import 'store_catalog.dart';
import 'store_listing.dart';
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
                _publish(items);
                notifyListeners();
              },
      );
      if (_token.isCancelled) return;
      if (replacing && result.isEmpty) {
        throw StateError('لم تصل بيانات المنتجات');
      }
      _publish(result);
      _rowsAt = DateTime.now();
      listingError = null;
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
