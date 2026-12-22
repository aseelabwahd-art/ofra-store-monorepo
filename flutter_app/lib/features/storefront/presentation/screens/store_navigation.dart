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
          if (MediaQuery.viewInsetsOf(ctx).bottom == 0)
            ValueListenableBuilder<StorefrontBundle?>(
              valueListenable: _activeBundle,
              builder: (_, value, _) {
                // Direct #account and OAuth returns can precede the first bundle.
                final bundle = value ?? const StorefrontBundle();
                final settings = bundle.settings;
                return _header(
                  bundle,
                  '',
                  _parseColor(
                    settings['primary_color'] ?? settings['accent_color'],
                    const Color(0xFFC6A15B),
                  ),
                  _parseColor(
                    settings['secondary_color'] ?? settings['dark_color'],
                    const Color(0xFF0D0D0F),
                  ),
                  ref.read(currencyProvider).code,
                ).bar;
              },
            ),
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

  void _search(StorefrontBundle initial, _Row box, Widget searchIcon) {
    final color = _parseColor(box['text_color'], Colors.white);
    final session = _session;
    var query = '';
    showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, update) => Dialog(
          key: const ValueKey('store-search-dialog'),
          alignment: Alignment.topCenter,
          insetPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
          clipBehavior: Clip.antiAlias,
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 720),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  key: const ValueKey('store-search-field'),
                  autofocus: true,
                  textInputAction: TextInputAction.search,
                  style: TextStyle(
                    color: color,
                    fontFamily: box['font_family'],
                  ),
                  cursorColor: color,
                  decoration: InputDecoration(
                    filled: true,
                    border: InputBorder.none,
                    fillColor: _parseColor(box['bg_color'], Colors.black87),
                    hintText: english
                        ? 'Search products'
                        : 'ابحث عن منتج أو علامة تجارية',
                    hintStyle: TextStyle(
                      color: color.withValues(alpha: .75),
                      fontSize: 13,
                    ),
                    prefixIcon: searchIcon,
                    suffixIcon: IconButton(
                      tooltip: english ? 'Close' : 'إغلاق',
                      icon: Icon(Icons.close, color: color),
                      onPressed: () => Navigator.pop(ctx),
                    ),
                  ),
                  onChanged: (value) {
                    if (query.isEmpty && value.trim().isNotEmpty) {
                      unawaited(session.ensureRows(refresh: session.stale));
                    }
                    update(() => query = value.trim());
                  },
                ),
                if (query.isNotEmpty)
                  Flexible(
                    child: ListenableBuilder(
                      listenable: session,
                      builder: (_, _) {
                        final rows = session.rows ?? const <_Row>[];
                        final results = session.index.search(
                          rows,
                          (session.bundle.value ?? initial).brands,
                          query,
                        );
                        if (results.isEmpty) {
                          return Padding(
                            padding: const EdgeInsets.all(20),
                            child: session.loadingRows
                                ? const LinearProgressIndicator()
                                : session.listingError != null
                                ? TextButton(
                                    onPressed: () =>
                                        session.ensureRows(refresh: true),
                                    child: const Text('إعادة المحاولة'),
                                  )
                                : Text(
                                    english ? 'No results' : 'لا توجد نتائج',
                                  ),
                          );
                        }
                        return GridView.builder(
                          key: ValueKey(query),
                          keyboardDismissBehavior:
                              ScrollViewKeyboardDismissBehavior.onDrag,
                          padding: const EdgeInsets.all(6),
                          gridDelegate: StoreProductCard.grid,
                          itemCount: results.length,
                          itemBuilder: (_, i) =>
                              _card(ProductModel.fromJson(results[i])),
                        );
                      },
                    ),
                  ),
              ],
            ),
          ),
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
    final rows = await _session.products();
    return rows
        .where(
          (r) =>
              r['is_active'] != false &&
              (switch (type) {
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

  void _product(ProductModel product) {
    final session = _session;
    session.startListing();
    Navigator.push(
      context,
      _storeRoute(
        'product',
        builder: (_) => ListenableBuilder(
          listenable: session,
          builder: (_, _) {
            final rows = session.rows;
            final current = rows
                ?.where((r) => rowId(r) == product.id)
                .firstOrNull;
            return ProductDetailsScreen(
              initialProduct: product,
              suggestions: rows == null
                  ? null
                  : productSuggestions<_Row>(
                      product.id,
                      rows.where((r) => r['is_active'] != false),
                      idOf: rowId,
                      toProduct: ProductModel.fromJson,
                      relevance: current == null
                          ? null
                          : (r) => session.index.similarity(current, r),
                    ),
              onOpenCart: _openCart,
              onSelectSuggestedProduct: _product,
            );
          },
        ),
      ),
    );
  }
}
