part of 'storefront_home_screen.dart';

class _Strip extends StatefulWidget {
  static const gutter = EdgeInsets.symmetric(horizontal: 4);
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
          padding: EdgeInsets.zero,
          scrollDirection: Axis.horizontal,
          controller: controller,
          itemCount: widget.auto && widget.items.length > 1
              ? null
              : widget.items.length,
          itemBuilder: (_, i) => Padding(
            padding: _Strip.gutter,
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
      : CachedNetworkImage(
          imageUrl: url,
          memCacheWidth: 160,
          maxWidthDiskCache: 240,
          fit: contain ? BoxFit.contain : BoxFit.cover,
          errorWidget: (_, error, _) {
            debugPrint('تعذر تحميل الصورة $error');
            return Icon(fallback);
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
                color: brand
                    ? _parseColor(
                        r['logo_bg_color'] ?? r['bg_color'],
                        _parseColor(
                          bundle.settings['surface_color'],
                          Colors.white,
                        ),
                      )
                    : _parseColor(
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
      primary: false,
      padding: EdgeInsets.zero,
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
      padding: const EdgeInsets.only(top: 8),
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

    final current =
        bundle
            .sectionChildren(sec)
            .where((s) => rowId(s) == _branches[id]?['id']?.toString())
            .firstOrNull ??
        sec;
    final brands = bundle.related(current, 'brand');
    final cats = bundle.related(current, 'category');
    final subs = bundle.sectionChildren(sec);
    final chip = _chips[id];
    final limit =
        (int.tryParse('${current['items_limit'] ?? sec['items_limit']}') ?? 15)
            .clamp(1, 15);
    final config = _asMap(current['element_layout']);
    final parentConfig = _asMap(sec['element_layout']);
    final modes = _asMap(config['modes']);
    final parentModes = _asMap(parentConfig['modes']);
    final groups = <String, Widget>{};
    void group(
      String kind,
      List<Widget> children,
      double height,
      double width,
    ) {
      if (children.isEmpty) return;
      final mode = (modes[kind] ?? parentModes[kind] ?? 'horizontal')
          .toString();
      groups[kind] = _layout(
        children,
        mode,
        height,
        width,
        direction: current['direction'] ?? 'rtl',
        speed: int.tryParse('${current['marquee_speed']}') ?? 15,
      );
    }

    if (current['show_brands_bar'] != false) {
      group(
        'brands',
        [for (final b in brands) _tile(bundle, b, true)],
        124,
        120,
      );
    }
    group(
      'categories',
      [
        for (final c in cats)
          _pill(
            c,
            chip != null && rowId(chip) == rowId(c),
            (on) => _toggleChip(id, c, on),
          ),
      ],
      54,
      144,
    );
    group(
      'branches',
      [
        for (final sub in subs)
          _pill(
            sub,
            rowId(current) == rowId(sub),
            (on) => _selectBranch(id, sub, on),
          ),
      ],
      54,
      144,
    );
    if (current['section_type'] != 'banners') {
      groups['products'] = _productList(
        bundle,
        'section',
        current,
        chip: chip,
        limit: limit,
      );
    }
    final requested = config['order'] ?? parentConfig['order'];
    final order = <String>{
      if (requested is List)
        ...requested.whereType<String>().where(groups.containsKey),
      ...groups.keys,
    };
    return Card(
      margin: EdgeInsets.zero,
      elevation: 0,
      key: sectionKeys.putIfAbsent(id, () => GlobalKey()),
      color: _parseColor(
        sec['bg_color'],
        _parseColor(bundle.settings['surface_color'], Colors.white),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (current['show_banner'] != false)
            for (final b in bundle.banners.where(
              (b) =>
                  id.isNotEmpty &&
                  _section(b) == rowId(current) &&
                  b['is_active'] != false &&
                  _bannerPosition(b) != 'popup',
            ))
              banner(b),
          Row(
            children: [
              Expanded(
                child: InkWell(
                  onTap: () => _collection(bundle, 'section', sec),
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
              ),
              TextButton(
                onPressed: () => _collection(bundle, 'section', sec),
                child: Text(english ? 'View all' : 'عرض الكل'),
              ),
            ],
          ),
          for (final kind in order) groups[kind]!,
        ],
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
    _session.startListing();
    return ListenableBuilder(
      listenable: _session,
      builder: (ctx, _) {
        final rows = _session.rows;
        final error = _session.listingError;
        if (rows == null && error != null) {
          return TextButton(
            onPressed: _reload,
            child: Text(_requestMessage(error)),
          );
        }
        if (rows == null) return const LinearProgressIndicator();
        final items = bundle.selectProducts(
          rows,
          type,
          row,
          chip: chip,
          index: _session.index,
        );
        if (items.isEmpty) {
          if (_session.loadingRows) return const LinearProgressIndicator();
          if (error != null) {
            return TextButton(
              onPressed: _reload,
              child: Text(_requestMessage(error)),
            );
          }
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
            padding: EdgeInsets.zero,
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
        final products = items.take(limit).map(card).toList();
        if (layout.mode == 'grid') {
          return GridView(
            key: selection,
            gridDelegate: StoreProductCard.grid,
            padding: EdgeInsets.zero,
            primary: false,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            children: products,
          );
        }
        return LayoutBuilder(
          key: selection,
          builder: (_, bounds) {
            final gap = _Strip.gutter.horizontal;
            final columns =
                (bounds.maxWidth / (StoreProductCard.maxWidth + gap)).ceil();
            final width = columns > 0
                ? (bounds.maxWidth / columns - gap).clamp(
                    0.0,
                    StoreProductCard.maxWidth,
                  )
                : 0.0;
            return _Strip(
              [
                for (final product in products)
                  SizedBox(width: width, child: product),
              ],
              height: StoreProductCard.height,
              auto: layout.mode == 'marquee',
              direction: layout.direction,
              speed: (int.tryParse(row['marquee_speed'].toString()) ?? 15)
                  .clamp(3, 120),
            );
          },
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

  void _collection(StorefrontBundle initial, String type, _Row original) {
    final id = rowId(original);
    final selectedIds = <String>[];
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
                        _pill(
                          {'title_ar': 'الكل', 'title_en': 'All'},
                          selected == null,
                          (_) => update(() => selectedIds.length = depth),
                        ),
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
                    body: Column(
                      children: [
                        ...bars,
                        Expanded(child: _productList(bundle, type, active)),
                      ],
                    ),
                  );
                },
              );
            }
            return Scaffold(
              appBar: AppBar(title: Text(_name(row))),
              body: _productList(bundle, type, row),
            );
          },
        ),
      ),
    );
  }
}
