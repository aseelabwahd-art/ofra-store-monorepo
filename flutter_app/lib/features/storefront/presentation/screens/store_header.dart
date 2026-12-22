part of 'storefront_home_screen.dart';

extension _Header on _StorefrontHomeScreenState {
  Widget _announcement(
    _Row s,
    List<String> messages,
    Color bg,
    Color fg,
    String font,
  ) {
    final mode = _text(s, ['announcement_display_mode'], 'rotate');
    final duration = Duration(
      seconds: (int.tryParse('${s['announcement_interval_sec']}') ?? 5).clamp(
        1,
        86400,
      ),
    );
    final link = _text(s, ['announcement_link']);
    return Material(
      color: bg,
      child: InkWell(
        onTap: link.isEmpty ? null : () => _external(link),
        child: SizedBox(
          height: 36,
          width: double.infinity,
          child: AnnouncementStrip(
            key: ValueKey((mode, duration, messages.join('|'))),
            messages: messages,
            mode: mode,
            duration: duration,
            style: TextStyle(
              color: fg,
              fontSize: 14,
              fontFamily: font.isEmpty ? null : font,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ),
    );
  }

  ({Widget header, Widget bar}) _header(
    StorefrontBundle bundle,
    String title,
    Color fg,
    Color bg,
    String currencyCode,
  ) {
    final s = bundle.settings;
    final custom = _asMap(_asMap(s['social_links'])['__header_custom']);
    final icons = {..._asMap(custom['icons']), ..._asMap(s['header_icons'])};
    final box = {..._asMap(custom['searchBox']), ..._asMap(s['search_box'])};
    final logoUrl = _text(s, ['logo_url', 'dark_logo_url']);
    final name = FittedBox(
      fit: BoxFit.scaleDown,
      child: Text(
        title,
        style: TextStyle(color: fg, fontSize: 21, fontWeight: FontWeight.bold),
      ),
    );
    final logo = Center(
      child: SizedBox(
        height: 60,
        width: 220,
        child: logoUrl.isEmpty
            ? name
            : Image.network(
                logoUrl,
                semanticLabel: title,
                fit: BoxFit.contain,
                errorBuilder: (_, e, st) {
                  debugPrint('Logo: $e');
                  return name;
                },
              ),
      ),
    );
    Widget button(
      String id,
      String label,
      IconData icon,
      VoidCallback? action,
    ) {
      final item = _asMap(icons[id]);
      final color = _parseColor(item['color'], fg);
      final image = _text(item, ['image_url']);
      final fallback = Icon(icon, color: color, size: 23);
      final contrast =
          (color.computeLuminance() - bg.computeLuminance()).abs() < .18;
      return SizedBox.square(
        dimension: 48,
        child: Center(
          child: IconButton(
            key: ValueKey('store-$id'),
            tooltip: label,
            style: IconButton.styleFrom(
              backgroundColor: _parseColor(
                item['bg_color'],
                contrast
                    ? (color.computeLuminance() < .4
                          ? Colors.white
                          : Colors.black)
                    : Colors.transparent,
              ),
            ),
            onPressed: action,
            icon: image.isEmpty
                ? fallback
                : Image.network(
                    image,
                    width: 23,
                    height: 23,
                    color: color,
                    fit: BoxFit.contain,
                    errorBuilder: (_, e, st) {
                      debugPrint('$id: $e');
                      return fallback;
                    },
                  ),
          ),
        ),
      );
    }

    final actions = {
      'menu': button(
        'menu',
        english ? 'Menu' : 'القائمة',
        Icons.menu,
        () => _menu(bundle),
      ),
      'language': button(
        'language',
        english ? 'العربية' : 'English',
        Icons.language,
        toggleLanguage,
      ),
      'home': button(
        'home',
        english ? 'Home' : 'الرئيسية',
        Icons.home_outlined,
        () {
          final home = ModalRoute.of(context);
          if (home != null && !home.isCurrent) {
            Navigator.of(context)
                .popUntil((route) => route == home || route.isFirst);
          }
          if (scroll.hasClients) {
            scroll.animateTo(
              0,
              duration: const Duration(milliseconds: 300),
              curve: Curves.easeOut,
            );
          }
        },
      ),
      'account': button(
        'account',
        english ? 'Account' : 'حساب العميل',
        Icons.person_outline,
        _account,
      ),
      'cart': button(
        'cart',
        english ? 'Cart' : 'السلة',
        Icons.shopping_bag_outlined,
        _openCart,
      ),
      'currency': button(
        'currency',
        currencyCode,
        Icons.currency_exchange,
        () => _currency(),
      ),
      'search': button(
        'search',
        english ? 'Search' : 'البحث',
        Icons.search,
        () => _search(
          bundle,
          box,
          button(
            'search',
            english ? 'Search' : 'البحث',
            Icons.search,
            () => FocusManager.instance.primaryFocus?.unfocus(),
          ),
        ),
      ),
    };
    final desktop = actions.values.toList();
    final header = LayoutBuilder(
      builder: (context, c) {
        if (c.maxWidth >= 620) {
          return SizedBox(
            height: 80,
            child: Row(
              children: [
                Expanded(
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: desktop.take(3).toList(),
                  ),
                ),
                SizedBox(width: 210, child: logo),
                Expanded(
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: desktop.skip(3).toList(),
                  ),
                ),
              ],
            ),
          );
        }
        return SizedBox(
          height: 68,
          child: Row(
            textDirection: TextDirection.rtl,
            children: [
              actions['menu']!,
              actions['search']!,
              Expanded(child: logo),
              actions['currency']!,
              actions['language']!,
            ],
          ),
        );
      },
    );
    final bar = LayoutBuilder(
      builder: (ctx, constraints) {
        if (constraints.maxWidth - MediaQuery.paddingOf(ctx).horizontal >=
            620) {
          return const SizedBox.shrink();
        }
        final route = ModalRoute.of(ctx);
        return Material(
          key: const ValueKey('mobile-store-bar'),
          color: bg,
          child: SafeArea(
            top: false,
            child: SizedBox(
              height: 56,
              child: Row(
                textDirection: TextDirection.rtl,
                mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                children: [
                  actions['home']!,
                  button(
                    'back',
                    english ? 'Back' : 'رجوع',
                    Icons.arrow_back,
                    () async {
                      final handled = await Navigator.of(ctx).maybePop();
                      if (!handled && ctx.mounted) {
                        ScaffoldMessenger.of(ctx)
                          ..hideCurrentSnackBar()
                          ..showSnackBar(
                            SnackBar(
                              content: Text(
                                english
                                    ? 'Already on home'
                                    : 'أنت في الصفحة الرئيسية',
                              ),
                            ),
                          );
                      }
                    },
                  ),
                  IgnorePointer(
                    ignoring: route?.settings.name == 'cart',
                    child: actions['cart']!,
                  ),
                  IgnorePointer(
                    ignoring: route?.settings.name == 'account',
                    child: actions['account']!,
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
    return (header: header, bar: bar);
  }
}

class AnnouncementStrip extends StatefulWidget {
  final List<String> messages;
  final String mode;
  final Duration duration;
  final TextStyle style;
  const AnnouncementStrip({
    super.key,
    required this.messages,
    required this.mode,
    required this.duration,
    required this.style,
  });
  @override
  State<AnnouncementStrip> createState() => _AnnouncementStripState();
}

class _AnnouncementStripState extends State<AnnouncementStrip>
    with SingleTickerProviderStateMixin {
  late final AnimationController motion = AnimationController(
    vsync: this,
    duration: widget.duration * widget.messages.length,
  );
  Timer? timer;
  int index = 0;
  bool get marquee => widget.mode.startsWith('marquee');
  @override
  void initState() {
    super.initState();
    if (marquee) {
      motion.repeat();
    } else if (widget.messages.length > 1) {
      timer = Timer.periodic(
        widget.duration,
        (_) => setState(() => index = (index + 1) % widget.messages.length),
      );
    }
  }

  @override
  void dispose() {
    timer?.cancel();
    motion.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (!marquee) {
      final child = Center(
        key: ValueKey(index),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10),
          child: FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              widget.messages[index],
              style: widget.style,
              maxLines: 1,
            ),
          ),
        ),
      );
      if (widget.mode != 'drop') return child;
      return ClipRect(
        child: AnimatedSwitcher(
          duration: const Duration(milliseconds: 360),
          transitionBuilder: (child, animation) => SlideTransition(
            position: Tween(
              begin: const Offset(0, -1),
              end: Offset.zero,
            ).animate(animation),
            child: child,
          ),
          child: child,
        ),
      );
    }
    final text = widget.messages.join('   •   ');
    final painter = TextPainter(
      text: TextSpan(text: text, style: widget.style),
      textDirection: Directionality.of(context),
      textScaler: MediaQuery.textScalerOf(context),
      maxLines: 1,
    )..layout();
    final width = painter.width.ceilToDouble() + 32;
    painter.dispose();
    return LayoutBuilder(
      builder: (context, c) => ClipRect(
        child: OverflowBox(
          alignment: Alignment.centerLeft,
          minWidth: 0,
          maxWidth: double.infinity,
          child: AnimatedBuilder(
            animation: motion,
            builder: (_, child) => Transform.translate(
              offset: Offset(
                -width *
                    (widget.mode == 'marquee_ltr'
                        ? 1 - motion.value
                        : motion.value),
                0,
              ),
              child: child,
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              textDirection: TextDirection.ltr,
              children: List.generate(
                (c.maxWidth / width).ceil() + 1,
                (_) => SizedBox(
                  width: width,
                  child: Center(
                    child: Text(
                      text,
                      maxLines: 1,
                      softWrap: false,
                      style: widget.style,
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
