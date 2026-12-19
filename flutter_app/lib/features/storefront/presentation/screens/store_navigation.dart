part of 'storefront_home_screen.dart';

extension _Navigation on _StorefrontHomeScreenState {
  MaterialPageRoute<void> _storeRoute(
    String name, {
    required WidgetBuilder builder,
  }) => MaterialPageRoute<void>(
    settings: RouteSettings(name: name),
    builder: (ctx) {
      // Preserve the page and its form state when the viewport changes.
      return Column(
        children: [
          Expanded(child: builder(ctx)),
          if (MediaQuery.viewInsetsOf(ctx).bottom == 0) _mobileBar,
        ],
      );
    },
  );

  void _openCart() {
    if (widget.onOpenCart != null) return widget.onOpenCart!();
    Navigator.push(
      context,
      _storeRoute('cart', builder: (_) => const CheckoutScreen()),
    );
  }

  void _openCatalog() {
    if (widget.onOpenFullCatalog != null) return widget.onOpenFullCatalog!();
    Navigator.push(
      context,
      _storeRoute(
        'catalog',
        builder: (_) => CatalogScreen(
          onOpenProduct: _product,
          onOpenCart: _openCart,
          controls: _controls,
          english: english,
        ),
      ),
    );
  }

  void _error(Object e) {
    if (e is DioException) e = _requestMessage(e);
    if (mounted) {
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  String _requestMessage(Object? error) {
    final fallback = english
        ? 'Could not load data. Please try again.'
        : 'تعذر تحميل البيانات، حاول مجددًا.';
    if (error is! DioException) return fallback;
    final data = error.response?.data;
    if (data is Map && data['code'] == '22001') {
      return english
          ? 'A field is too long.'
          : 'تجاوزت إحدى القيم الطول المسموح.';
    }
    return switch (error.response?.statusCode) {
      400 => english ? 'Invalid request.' : 'طلب غير صالح.',
      401 || 403 => english ? 'Access denied.' : 'تعذر التحقق من الصلاحية.',
      404 => english ? 'Item not found.' : 'العنصر غير موجود.',
      _ => fallback,
    };
  }

  Future<void> _external(String url) async {
    try {
      final uri = Uri.tryParse(url.trim());
      if (uri == null ||
          uri.userInfo.isNotEmpty ||
          RegExp(
            r'[\x00-\x1f\x7f]|%0[ad]',
            caseSensitive: false,
          ).hasMatch(url) ||
          !['http', 'https', 'tel', 'mailto'].contains(uri.scheme) ||
          (['tel', 'mailto'].contains(uri.scheme) &&
              (uri.hasAuthority || uri.path.trim().isEmpty)) ||
          (['http', 'https'].contains(uri.scheme) && uri.host.isEmpty) ||
          !await launchUrl(uri)) {
        throw const FormatException();
      }
    } catch (_) {
      _error(english ? 'Cannot open link' : 'تعذر فتح الرابط');
    }
  }

  void _currency() {
    showModalBottomSheet(
      context: context,
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (final currency in AppCurrency.values)
              ListTile(
                title: Text(english ? currency.code : currency.labelAr),
                onTap: () {
                  ref.read(currencyProvider.notifier).setCurrency(currency);
                  Navigator.pop(ctx);
                },
              ),
          ],
        ),
      ),
    );
  }

  void _search(_Row box) {
    final color = _parseColor(box['text_color'], Colors.white);
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        content: TextField(
          autofocus: true,
          textInputAction: TextInputAction.search,
          style: TextStyle(color: color, fontFamily: box['font_family']),
          cursorColor: color,
          decoration: InputDecoration(
            filled: true,
            fillColor: _parseColor(box['bg_color'], Colors.black87),
            hintText: english ? 'Search' : 'بحث',
            hintStyle: TextStyle(color: color),
            prefixIcon: Icon(Icons.search, color: color),
          ),
          onSubmitted: (value) {
            Navigator.pop(ctx);
            _results(value.trim(), _products('search', value.trim()));
          },
        ),
      ),
    );
  }

  bool _matches(_Row row, String value) => [
    'id',
    'slug',
    'sku',
    'name_ar',
    'name_en',
    'title_ar',
    'title_en',
  ].any((k) => row[k]?.toString().trim().toLowerCase() == value.toLowerCase());

  Future<void> _navigate(
    StorefrontBundle bundle,
    String type,
    String value,
  ) async {
    try {
      if (value.isEmpty) throw StateError('قيمة هدف البانر مفقودة');
      if (type == 'url') return await _external(value);
      if (type == 'product') {
        final products = await _products(type, value);
        if (!mounted) return;
        if (products.length != 1) throw StateError('تعذر تحديد المنتج $value');
        if (mounted) _product(products.single);
        return;
      }
      final rows = switch (type) {
        'section' => bundle.sections,
        'brand' => bundle.brands,
        'category' => bundle.categories,
        _ => throw StateError('نوع هدف غير معروف $type'),
      };
      final matches = rows.where((row) => _matches(row, value));
      if (matches.length != 1) throw StateError('تعذر تحديد الهدف $value');
      final id = _text(matches.single, ['id']);
      if (type == 'section') {
        final target = sectionKeys[id]?.currentContext;
        if (target == null) {
          _collection(bundle, 'section', matches.single);
          return;
        }
        await Scrollable.ensureVisible(
          target,
          duration: const Duration(milliseconds: 350),
        );
      } else {
        _collection(bundle, type, matches.single);
      }
    } catch (e) {
      _error(e);
    }
  }

  // The public listing includes category_id and brand_id on each page.
  Future<List<ProductModel>> _products(String type, String value) async {
    final rows = type == 'search'
        ? await _loadRows(search: value)
        : await (_listing ??= _loadRows());
    return rows
        .where(
          (r) =>
              r['is_active'] != false &&
              (switch (type) {
                'search' => true,
                'category' =>
                  r['category_id']?.toString().trim() == value.trim(),
                'brand' => r['brand_id']?.toString().trim() == value.trim(),
                'section' => linked(r, value),
                _ => _matches(r, value),
              }),
        )
        .map(ProductModel.fromJson)
        .toList();
  }

  Future<List<_Row>> _loadRows({String search = ''}) async {
    final items = <_Row>[];
    final seen = <String>{};
    final dio = ref.read(dioProvider);
    final revision = DateTime.now().microsecondsSinceEpoch;
    final token = _requests;
    int? total;
    for (var page = 1; ; page++) {
      if (token.isCancelled) throw token.cancelError!;
      final res = await dio.get(
        ApiConstants.productsEndpoint,
        cancelToken: token,
        queryParameters: {
          '_rev': revision,
          'page': page,
          'limit': 50,
          if (search.isNotEmpty) 'search': search,
        },
      );
      final data = res.data as Map;
      if (data['ok'] != true) {
        throw StateError(data['error']?.toString() ?? 'تعذر تحميل المنتجات');
      }
      final rows = data['items'] as List;
      total ??= int.tryParse('${data['total']}');
      var addedInPage = 0;
      for (final row in rows.cast<_Row>()) {
        final id = rowId(row);
        if (id.isEmpty || !seen.add(id)) continue;
        addedInPage++;
        if (row['is_active'] != false) items.add({...row});
      }
      if (addedInPage == 0 ||
          (total != null && seen.length >= total) ||
          (total == null && rows.length < 50)) {
        break;
      }
      if (page >= (total ?? 1000)) throw StateError('تعذر إكمال الصفحات');
    }
    if (search.isEmpty) {
      final incomplete = items
          .where(
            (r) =>
                r['id'] != null &&
                (r['home_section_ids'] == null || r['tags'] == null),
          )
          .toList();
      if (incomplete.isNotEmpty) {
        await _attachSectionFields(dio, incomplete, token);
      }
    }
    return items;
  }

  Future<void> _attachSectionFields(
    Dio dio,
    List<_Row> rows,
    CancelToken token,
  ) async {
    const url = storeReadUrl;
    const key = storeReadKey;
    if (url.isEmpty || key.isEmpty) return;
    final byId = {for (final r in rows) rowId(r): r};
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
            options: Options(
              headers: {
                'apikey': key,
                if (!key.startsWith('sb_publishable_'))
                  'Authorization': 'Bearer $key',
              },
            ),
            queryParameters: {
              'select':
                  'id,category_id,brand_id,variants,gallery_images,description_images,tags,home_section_ids,sales_count,views_count,created_at,manage_stock,tag_slug,ofra_rev_${DateTime.now().millisecondsSinceEpoch}:id',
              'is_active': 'not.is.false',
              'id': 'in.($ids)',
            },
          );
          for (final item
              in response.data?.whereType<_Row>() ?? const <_Row>[]) {
            final row = byId[rowId(item)];
            if (row == null || item['is_active'] == false) continue;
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
        } on DioException catch (error) {
          // Optional data must not block the listing or repeat a failed query.
          if (error.type == DioExceptionType.cancel) rethrow;
          stopped = true;
        }
      }
    }

    await Future.wait([worker(), worker(), worker()]);
  }

  void _product(ProductModel product) => Navigator.push(
    context,
    _storeRoute(
      'product',
      builder: (_) => ProductDetailsScreen(
        initialProduct: product,
        onOpenCart: _openCart,
        onSelectSuggestedProduct: _product,
      ),
    ),
  );
  void _results(String title, Future<List<ProductModel>> products) {
    Navigator.push(
      context,
      _storeRoute(
        'results',
        builder: (_) => Scaffold(
          appBar: AppBar(title: Text(title)),
          body: FutureBuilder<List<ProductModel>>(
            future: products,
            builder: (context, snapshot) {
              if (snapshot.hasError) {
                return Center(child: Text(_requestMessage(snapshot.error)));
              }
              final list = snapshot.data;
              if (list == null) {
                return const Center(child: CircularProgressIndicator());
              }
              if (list.isEmpty) {
                return Center(
                  child: Text(english ? 'No results' : 'لا توجد نتائج'),
                );
              }
              return GridView.builder(
                padding: const EdgeInsets.all(12),
                gridDelegate: StoreProductCard.grid,
                itemCount: list.length,
                itemBuilder: (_, i) => _card(list[i]),
              );
            },
          ),
        ),
      ),
    );
  }
}
