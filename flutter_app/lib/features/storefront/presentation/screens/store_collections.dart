part of 'storefront_home_screen.dart';

class _Strip extends StatefulWidget {
  final List<Widget> items;
  final double height;
  final bool auto;
  final int speed;
  final String direction;
  const _Strip(
    this.items, {
    this.height = 54,
    this.auto = false,
    this.speed = 15,
    this.direction = 'rtl',
  });

  @override
  State<_Strip> createState() => _StripState();
}

class _StripState extends State<_Strip> {
  final controller = ScrollController();
  Timer? timer;
  bool touching = false;

  @override
  void initState() {
    super.initState();
    schedule();
  }

  @override
  void didUpdateWidget(_Strip oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.auto != oldWidget.auto ||
        widget.speed != oldWidget.speed ||
        widget.items.length != oldWidget.items.length) {
      schedule();
    }
  }

  void schedule() {
    timer?.cancel();
    if (!widget.auto || widget.items.length < 2) return;
    timer = Timer.periodic(
      Duration(
        milliseconds: (widget.speed * 1000 ~/ widget.items.length).clamp(
          850,
          6000,
        ),
      ),
      (_) {
        if (!controller.hasClients ||
            touching ||
            controller.position.isScrollingNotifier.value ||
            !TickerMode.valuesOf(context).enabled) {
          return;
        }
        controller.animateTo(
          controller.offset + (widget.height > 200 ? 200 : 100),
          curve: Curves.easeInOut,
          duration: const Duration(milliseconds: 850),
        );
      },
    );
  }

  @override
  void dispose() {
    timer?.cancel();
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Listener(
    onPointerDown: (_) => touching = true,
    onPointerCancel: (_) => touching = false,
    onPointerUp: (_) => touching = false,
    child: SizedBox(
      height: widget.height,
      child: ScrollConfiguration(
        behavior: ScrollConfiguration.of(context).copyWith(
          dragDevices: {
            ...ScrollConfiguration.of(context).dragDevices,
            PointerDeviceKind.mouse,
          },
        ),
        child: ListView.builder(
          reverse:
              widget.auto &&
              ((Directionality.of(context) == TextDirection.rtl) ==
                  (widget.direction == 'rtl')),
          scrollDirection: Axis.horizontal,
          controller: controller,
          itemCount: widget.auto && widget.items.length > 1
              ? null
              : widget.items.length,
          itemBuilder: (_, i) => Padding(
            padding: const EdgeInsets.symmetric(horizontal: 4),
            child: Center(child: widget.items[i % widget.items.length]),
          ),
        ),
      ),
    ),
  );
}

extension _Collections on _StorefrontHomeScreenState {
  String _name(_Row r) =>
      _text(r, ['name_ar', 'name_en', 'title_ar', 'title_en', 'name']);

  Widget _picture(String url, IconData fallback, {bool contain = false}) =>
      url.isEmpty
      ? Icon(fallback)
      : Image.network(
          url,
          fit: contain ? BoxFit.contain : BoxFit.cover,
          errorBuilder: (_, error, _) {
            debugPrint('تعذر تحميل الصورة $error');
            return const Icon(Icons.broken_image_outlined);
          },
        );

  Widget _tile(StorefrontBundle bundle, _Row r, bool brand) {
    final image = _text(r, [
      if (brand) 'logo_url',
      'icon_url',
      'image_url',
      'banner_url',
    ]);
    return InkWell(
      onTap: () => _collection(bundle, brand ? 'brand' : 'category', r),
      child: SizedBox(
        width: 92,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(brand ? 40 : 12),
              child: Container(
                width: 76,
                height: 76,
                color: _parseColor(
                  bundle.settings['surface_color'],
                  Colors.white,
                ),
                child: _picture(
                  image,
                  brand ? Icons.storefront_outlined : Icons.category_outlined,
                  contain: brand && r['logo_fit'] != 'cover',
                ),
              ),
            ),
            const SizedBox(height: 6),
            Text(
              _name(r),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: _parseColor(
                  r['title_color'] ?? r['text_color'],
                  _parseColor(
                    bundle.settings['text_primary_color'],
                    Colors.black87,
                  ),
                ),
                fontFamily: _text(r, [
                  'font_family',
                  'title_font',
                ], _text(bundle.settings, ['font_family_ar'])),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _layout(
    List<Widget> items,
    String mode,
    double height,
    double width, {
    int speed = 15,
    String direction = 'rtl',
  }) {
    if (mode != 'grid') {
      return _Strip(
        items,
        height: height,
        auto: mode == 'marquee',
        speed: speed,
        direction: direction,
      );
    }
    return GridView(
      gridDelegate: SliverGridDelegateWithMaxCrossAxisExtent(
        maxCrossAxisExtent: width,
        mainAxisExtent: height,
        crossAxisSpacing: 6,
      ),
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      children: items,
    );
  }

  Widget _group(
    StorefrontBundle bundle,
    List<_Row> rows,
    _Row options,
    String type,
  ) {
    final brand = type == 'brand';
    final fallback = brand
        ? (english ? 'Brands' : 'البراندات')
        : (english ? 'Categories' : 'فئات المنتجات');
    return Container(
      key: ValueKey('group-$type'),
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 8),
      color: _parseColor(options['${type}_bg'], Colors.transparent),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            _text(options, ['${type}_heading'], fallback),
            style: TextStyle(
              fontWeight: FontWeight.bold,
              fontSize: 18,
              color: _parseColor(
                options['${type}_title'],
                _parseColor(
                  bundle.settings['text_primary_color'],
                  Colors.black87,
                ),
              ),
              fontFamily: _text(options, [
                '${type}_font',
              ], _text(bundle.settings, ['font_family_ar'])),
            ),
          ),
          _layout(
            [for (final r in rows) _tile(bundle, r, brand)],
            layoutMode(options['${type}_mode']) ?? 'grid',
            124,
            112,
            direction: _text(options, ['${type}_direction'], 'rtl'),
          ),
        ],
      ),
    );
  }

  Widget _pill(_Row row, bool selected, ValueChanged<bool> select) =>
      ChoiceChip(
        label: Text(_name(row)),
        selected: selected,
        selectedColor: const Color(0xff201b12),
        backgroundColor: const Color(0xfffffaf0),
        showCheckmark: false,
        labelStyle: TextStyle(
          color: selected ? Colors.white : const Color(0xff382b15),
          fontWeight: selected ? FontWeight.bold : FontWeight.w500,
        ),
        side: BorderSide(
          color: selected ? const Color(0xff201b12) : const Color(0xffcfb581),
        ),
        shape: const StadiumBorder(),
        onSelected: select,
      );

  Widget _sectionCard(
    StorefrontBundle bundle,
    _Row sec,
    Widget Function(_Row) banner,
  ) {
    final id = rowId(sec);

    final current = _branches[id] ?? sec;
    final brands = bundle.related(current, 'brand');
    final cats = bundle.related(current, 'category');
    final subs = bundle.sectionChildren(sec);
    final chip = _chips[id];
    final limit =
        (int.tryParse('${current['items_limit'] ?? sec['items_limit']}') ?? 15)
            .clamp(1, 15);
    return Card(
      key: sectionKeys.putIfAbsent(id, () => GlobalKey()),
      color: _parseColor(
        sec['bg_color'],
        _parseColor(bundle.settings['surface_color'], Colors.white),
      ),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (current['show_banner'] != false)
              for (final b in bundle.banners.where(
                (b) => id.isNotEmpty && _section(b) == rowId(current),
              ))
                banner(b),
            if (brands.isNotEmpty && current['show_brands_bar'] != false)
              _Strip([
                for (final brand in brands.take(limit))
                  _tile(bundle, brand, true),
              ], height: 124),
            Row(
              children: [
                Expanded(
                  child: Text(
                    _name(sec),
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.bold,
                      fontFamily: sec['font_family'],
                      color: _parseColor(
                        sec['title_color'] ?? sec['text_color'],
                        Colors.black87,
                      ),
                    ),
                  ),
                ),
                TextButton(
                  onPressed: () => _collection(
                    bundle,
                    'section',
                    sec,
                    initialBranch: _branches[id],
                  ),
                  child: Text(english ? 'View all' : 'عرض الكل'),
                ),
              ],
            ),
            if (cats.isNotEmpty)
              _Strip([
                for (final c in cats)
                  _pill(
                    c,
                    chip != null && rowId(chip) == rowId(c),
                    (on) => _toggleChip(id, c, on),
                  ),
              ]),
            if (subs.isNotEmpty)
              _Strip([
                for (final sub in subs)
                  _pill(
                    sub,
                    rowId(current) == rowId(sub),
                    (on) => _selectBranch(id, sub, on),
                  ),
              ]),
            if (current['section_type'] != 'banners')
              _productList(
                bundle,
                'section',
                current,
                chip: chip,
                limit: limit,
              ),
          ],
        ),
      ),
    );
  }

  Widget _productList(
    StorefrontBundle bundle,
    String type,
    _Row row, {
    _Row? chip,
    int? limit,
  }) {
    return FutureBuilder<List<_Row>>(
      future: _listing ??= _loadRows(),
      builder: (ctx, snapshot) {
        if (snapshot.hasError) {
          return TextButton(
            onPressed: _reload,
            child: Text(_requestMessage(snapshot.error)),
          );
        }
        if (snapshot.connectionState != ConnectionState.done ||
            !snapshot.hasData) {
          return const LinearProgressIndicator();
        }
        final items = bundle.selectProducts(
          snapshot.data!,
          type,
          row,
          chip: chip,
        );
        if (items.isEmpty) {
          return Center(
            child: Text(english ? 'No results' : 'لا توجد منتجات متاحة حالياً'),
          );
        }
        final selection = ValueKey((
          type,
          rowId(row),
          chip == null ? null : rowId(chip),
        ));
        Widget card(_Row r) => KeyedSubtree(
          key: ValueKey(rowId(r)),
          child: _card(ProductModel.fromJson(r)),
        );
        if (limit == null) {
          return GridView.builder(
            key: selection,
            gridDelegate: StoreProductCard.grid,
            itemCount: items.length,
            itemBuilder: (_, i) => card(items[i]),
          );
        }
        final layout = resolveLayout([
          row,
          bundle.settings['sections_container'],
          bundle.settings,
        ]);
        return KeyedSubtree(
          key: selection,
          child: _layout(
            [
              for (final item in items.take(limit))
                SizedBox(
                  width: 192,
                  height: StoreProductCard.height,
                  child: card(item),
                ),
            ],
            layout.mode,
            StoreProductCard.height + 12,
            228,
            direction: layout.direction,
            speed: (int.tryParse(row['marquee_speed'].toString()) ?? 15).clamp(
              3,
              120,
            ),
          ),
        );
      },
    );
  }

  Widget _card(ProductModel product) => StoreProductCard(
    product: product,
    onDetails: () => _product(product),
    onCheckout: _openCart,
    english: english,
    controls: _controls,
  );

  void _collection(
    StorefrontBundle initial,
    String type,
    _Row original, {
    _Row? initialBranch,
  }) {
    final id = rowId(original);
    final selectedIds = <String>[
      if (initialBranch != null) rowId(initialBranch),
    ];
    Navigator.push(
      context,
      _storeRoute(
        type,
        builder: (_) => ValueListenableBuilder<StorefrontBundle?>(
          valueListenable: _activeBundle,
          builder: (_, latest, _) {
            final bundle = latest ?? initial;
            final rows = switch (type) {
              'brand' => bundle.brands,
              'category' => bundle.categories,
              _ => bundle.sections,
            };
            final row = rows.where((r) => rowId(r) == id).firstOrNull;
            if (row == null) {
              return Scaffold(
                appBar: AppBar(),
                body: const Center(child: Text('هذا العنصر لم يعد متاحاً')),
              );
            }
            final children = type == 'category'
                ? bundle.children(id)
                : type == 'section'
                ? bundle.sectionChildren(row)
                : <_Row>[];
            if (children.isNotEmpty) {
              return StatefulBuilder(
                builder: (context, update) {
                  var active = row;
                  final bars = <Widget>[];
                  var choices = children;
                  while (choices.isNotEmpty) {
                    final depth = bars.length;
                    final selected = depth < selectedIds.length
                        ? selectedIds[depth]
                        : null;
                    bars.add(
                      _Strip([
                        for (final child in choices)
                          _pill(
                            child,
                            rowId(child) == selected,
                            (enabled) => update(() {
                              selectedIds.length = depth;
                              if (enabled) selectedIds.add(rowId(child));
                            }),
                          ),
                      ]),
                    );
                    final next = choices
                        .where((c) => rowId(c) == selected)
                        .firstOrNull;
                    if (next == null) break;
                    active = next;
                    final activeId = rowId(active);
                    choices = type == 'category'
                        ? bundle.children(activeId)
                        : bundle.sectionChildren(active);
                  }
                  return Scaffold(
                    appBar: AppBar(title: Text(_name(row))),
                    body: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Column(
                        children: [
                          ...bars,
                          Expanded(child: _productList(bundle, type, active)),
                        ],
                      ),
                    ),
                  );
                },
              );
            }
            return Scaffold(
              appBar: AppBar(title: Text(_name(row))),
              body: Padding(
                padding: const EdgeInsets.all(12),
                child: _productList(bundle, type, row),
              ),
            );
          },
        ),
      ),
    );
  }
}
