import 'dart:ui' show PointerDeviceKind;
import 'dart:async';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/constants/api_constants.dart';
import '../../../auth/data/account_profile.dart';
import '../../../auth/presentation/screens/phone_otp_screen.dart';
import '../../../products/data/product_model.dart';
import '../../../products/data/product_suggestions.dart';
import '../../../products/presentation/screens/catalog_screen.dart';
import '../../../checkout/presentation/screens/checkout_screen.dart';
import '../../../products/presentation/screens/product_details_screen.dart';
import '../../../products/presentation/viewmodels/products_viewmodel.dart';

import 'dart:convert';

import '../../data/store_catalog.dart';
import '../../../../core/sync/store_layout.dart';
import '../../data/store_read.dart';
import '../../data/store_session.dart';
import '../../data/store_signals.dart';
import '../../../products/presentation/screens/product_card.dart';
import '../../data/updates.dart'
    if (dart.library.js_interop) '../../data/updates_web.dart';
import '../../../auth/presentation/viewmodels/auth_viewmodel.dart';

import 'package:dio/dio.dart';
import 'package:material_ui/material_ui.dart';
import 'package:video_player/video_player.dart';

import '../../data/storefront_repository.dart';

part 'store_header.dart';
part 'store_banner.dart';
part 'store_navigation.dart';
part 'store_collections.dart';
part 'store_footer.dart';

typedef _Row = Map<String, dynamic>;

class StorefrontHomeScreen extends ConsumerStatefulWidget {
  final VoidCallback? onOpenFullCatalog;
  final VoidCallback? onOpenCart;

  final StorefrontRepository? repository;
  final bool openAccount;
  const StorefrontHomeScreen({
    this.repository,
    this.openAccount = false,
    super.key,
    this.onOpenFullCatalog,
    this.onOpenCart,
  });

  @override
  ConsumerState<StorefrontHomeScreen> createState() =>
      _StorefrontHomeScreenState();
}

class _StorefrontHomeScreenState extends ConsumerState<StorefrontHomeScreen> {
  StoreSession get _session =>
      ref.read(storeSessionProvider(widget.repository));
  VoidCallback? _stopUpdates;
  StoreSignals? _signals;
  Timer? _pendingChange;
  bool _signalsStarted = false;
  bool _popupBannerScheduled = false;
  Future<void>? _refreshTask;
  bool get _refreshing => _refreshTask != null;
  StorefrontBundle? get _bundle => _session.bundle.value;
  ValueNotifier<StorefrontBundle?> get _activeBundle => _session.bundle;

  void _changed() {
    if (!mounted) return;
    _pendingChange ??= Timer(const Duration(milliseconds: 180), () {
      _pendingChange = null;
      if (_refreshing || _session.busy) {
        _changed();
        return;
      }
      unawaited(_refresh(force: true));
    });
  }

  Future<void> _refresh({bool force = false, bool manual = false}) {
    final pending = _refreshTask;
    if (pending != null) return pending;
    final task = _session.refresh(force: force).whenComplete(() {
      if (!mounted) return;
      setState(() => _refreshTask = null);
      if (manual &&
          _bundle != null &&
          (_session.bundleError != null || _session.listingError != null)) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              english
                  ? 'Refresh incomplete. Showing saved data.'
                  : 'تعذّر إكمال التحديث. نعرض آخر بيانات متاحة.',
            ),
          ),
        );
      }
    });
    _refreshTask = task;
    if (manual) setState(() {});
    return task;
  }

  final _branches = <String, _Row>{};
  Map<String, dynamic> _controls = const {};

  void _selectBranch(String id, _Row branch, bool selected) {
    setState(() {
      _chips.remove(id);
      if (selected) {
        _branches[id] = branch;
      } else {
        _branches.remove(id);
      }
    });
  }

  final _chips = <String, _Row>{};

  void _toggleChip(String id, _Row chip, bool selected) {
    setState(() {
      if (selected) {
        _chips[id] = chip;
      } else {
        _chips.remove(id);
      }
    });
  }

  Future<void> _reload() {
    _pendingChange?.cancel();
    _pendingChange = null;
    return _refresh(force: true, manual: true);
  }

  bool english = false;
  final scroll = ScrollController();
  final sectionKeys = <String, GlobalKey>{};
  @override
  void dispose() {
    _stopUpdates?.call();
    _signals?.dispose();
    _pendingChange?.cancel();
    scroll.dispose();
    super.dispose();
  }

  void toggleLanguage() => setState(() => english = !english);

  @override
  void initState() {
    super.initState();
    _stopUpdates = watchStore(_changed, () {
      if (_session.stale) _changed();
    });
    unawaited(_refresh());
    unawaited(
      _session.warm().then((_) {
        if (mounted && _bundle != null) setState(() {});
      }),
    );
    if (widget.openAccount) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _account();
      });
    }
  }

  String _text(
    Map<String, dynamic> row,
    List<String> keys, [
    String fallback = '',
  ]) {
    for (final k in [
      if (english) ...keys.where((k) => k.endsWith('_en')),
      ...keys,
    ]) {
      final v = row[k];
      if (v != null && v.toString().trim().isNotEmpty) {
        return v.toString().trim();
      }
    }
    return fallback;
  }

  Map<String, dynamic> _asMap(dynamic raw) {
    if (raw is Map) {
      return raw.map((k, v) => MapEntry(k.toString(), v));
    }
    if (raw is String && raw.trim().isNotEmpty) {
      try {
        final decoded = jsonDecode(raw);
        if (decoded is Map) {
          return decoded.map((k, v) => MapEntry(k.toString(), v));
        }
      } catch (error, stack) {
        FlutterError.reportError(
          FlutterErrorDetails(exception: error, stack: stack),
        );
      }
    }
    return const {};
  }

  Color _parseColor(dynamic raw, Color fallback) {
    if (raw == null) return fallback;
    var s = raw.toString().trim();
    if (s.isEmpty) return fallback;
    if (s.startsWith('#')) s = s.substring(1);
    if (s.length == 3) {
      s = s.split('').map((c) => '$c$c').join();
    }
    if (s.length == 6) s = 'FF$s';
    if (s.length != 8) return fallback;
    final val = int.tryParse(s, radix: 16);
    return val == null ? fallback : Color(val);
  }

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: english ? TextDirection.ltr : TextDirection.rtl,
      child: Builder(
        builder: (context) {
          if (_refreshing && _bundle == null) {
            return const Scaffold(
              backgroundColor: Color(0xFFF8F7F4),
              body: Center(
                child: CircularProgressIndicator(color: Color(0xFFC6A15B)),
              ),
            );
          }

          if (_session.bundleError != null && _bundle == null) {
            return Scaffold(
              body: Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Text(
                      'تعذّر الاتصال بالمتجر. تحقق من الإنترنت وحاول مجددًا.',
                    ),
                    ElevatedButton(
                      onPressed: _reload,
                      child: const Text('إعادة المحاولة'),
                    ),
                  ],
                ),
              ),
            );
          }
          final bundle = _bundle ?? const StorefrontBundle();
          final settings = bundle.settings;
          final social = _asMap(
            settings['social_links'] ?? settings['contacts_and_social'],
          );
          final btnCtrls = _asMap(social['__button_controls']);

          final appearance = _asMap(social['__storefront']);
          _controls = {
            ...settings,
            ...btnCtrls,
            for (final entry in _asMap(
              social['__quick_cart_card_custom'],
            ).entries)
              'quick_${entry.key}': entry.value,
          };
          if (!_signalsStarted &&
              widget.repository == null &&
              _bundle != null) {
            _signalsStarted = true;
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (!mounted) return;
              _signals ??= StoreSignals(_changed);
              unawaited(_signals!.start());
            });
          }
          final storeTitle = _text(settings, [
            'store_name_ar',
            'store_name_en',
          ], 'OFRA STORE');
          final primaryColor = _parseColor(
            settings['primary_color'] ?? settings['accent_color'],
            const Color(0xFFC6A15B),
          );
          final secondaryColor = _parseColor(
            settings['secondary_color'] ?? settings['dark_color'],
            const Color(0xFF0D0D0F),
          );
          final bgColor = _parseColor(
            settings['background_color'] ?? settings['bg_color'],
            const Color(0xFFF8F7F4),
          );
          final fontFamily = _text(settings, [
            'font_family_ar',
            'font_family_en',
          ]);

          final buttonBgColor = _parseColor(
            btnCtrls['ctrl_all_btns_bg'] ??
                btnCtrls['ctrl_shop_now_bg'] ??
                settings['button_bg_color'],
            secondaryColor,
          );
          final buttonFgColor = _parseColor(
            btnCtrls['ctrl_all_btns_text'] ??
                btnCtrls['ctrl_shop_now_text'] ??
                settings['button_fg_color'],
            primaryColor,
          );

          final announcementActive = settings['announcement_active'] != false;
          final announcementItems = settings['announcement_items'] is List
              ? (settings['announcement_items'] as List)
                    .map((e) => e.toString().trim())
                    .where((e) => e.isNotEmpty)
                    .toList()
              : const <String>[];
          final announcementText = _text(settings, [
            'announcement_text_ar',
            'announcement_text_en',
          ], announcementItems.isNotEmpty ? announcementItems.first : '');
          final announcementBg = _parseColor(
            settings['announcement_bg_color'],
            secondaryColor,
          );
          final announcementFg = _parseColor(
            settings['announcement_text_color'],
            primaryColor,
          );

          final messages = {
            ...announcementItems,
            if (announcementText.isNotEmpty) announcementText,
          }.toList();
          final showBar = announcementActive && messages.isNotEmpty;
          final banners = bundle.banners
              .where((b) => b['is_active'] != false)
              .toList();
          final homeBanners = banners.where((b) => _section(b).isEmpty);
          final heroBanners = homeBanners.where(
            (b) => !['mid', 'bottom', 'popup'].contains(_bannerPosition(b)),
          );
          final middleBanners = homeBanners
              .where((b) => _bannerPosition(b) == 'mid')
              .toList();
          final bottomBanners = homeBanners.where(
            (b) => _bannerPosition(b) == 'bottom',
          );
          _Row? popupBanner;
          for (final b in banners) {
            if (_bannerPosition(b) == 'popup') {
              popupBanner = b;
              break;
            }
          }
          _schedulePopupBanner(popupBanner, bundle, fontFamily);
          final topSections = bundle.sections
              .where((s) => parentOf(s).isEmpty)
              .toList();
          final sectionIds = bundle.sections
              .map((s) => _text(s, ['id']))
              .toSet();
          final orphan = banners.where(
            (b) => _section(b).isNotEmpty && !sectionIds.contains(_section(b)),
          );
          Widget banner(_Row b) => _banner(b, bundle, fontFamily);

          final controls = _header(
            bundle,
            storeTitle,
            primaryColor,
            secondaryColor,
            ref.watch(currencyProvider).code,
          );
          return Scaffold(
            bottomNavigationBar: controls.bar,
            backgroundColor: bgColor,

            body: Column(
              children: [
                Material(
                  color: secondaryColor,
                  child: SafeArea(
                    bottom: false,
                    child: Column(
                      children: [
                        if (showBar)
                          _announcement(
                            settings,
                            messages,
                            announcementBg,
                            announcementFg,
                            fontFamily,
                          ),
                        controls.header,
                      ],
                    ),
                  ),
                ),
                Expanded(
                  child: SafeArea(
                    top: false,
                    child: RefreshIndicator(
                      color: primaryColor,
                      onRefresh: _reload,
                      child: SingleChildScrollView(
                        controller: scroll,
                        physics: const AlwaysScrollableScrollPhysics(),
                        child: Padding(
                          padding: EdgeInsets.symmetric(
                            horizontal: MediaQuery.sizeOf(context).width < 600
                                ? 8
                                : 0,
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              for (final b in heroBanners) banner(b),
                              if (bundle.brands.isNotEmpty &&
                                  appearance['brand_visible'] != false)
                                _group(
                                  bundle,
                                  bundle.brands,
                                  appearance,
                                  'brand',
                                ),
                              if (bundle.children('').isNotEmpty &&
                                  appearance['category_visible'] != false)
                                _group(
                                  bundle,
                                  bundle.children(''),
                                  appearance,
                                  'category',
                                ),
                              for (
                                var index = 0;
                                index < topSections.length;
                                index++
                              ) ...[
                                _sectionCard(
                                  bundle,
                                  topSections[index],
                                  banner,
                                ),
                                if (index == 0)
                                  for (final b in middleBanners) banner(b),
                              ],
                              if (topSections.isEmpty)
                                for (final b in middleBanners) banner(b),
                              for (final b in bottomBanners) banner(b),
                              const SizedBox(height: 12),
                              ElevatedButton.icon(
                                onPressed: _openCatalog,
                                icon: const Icon(Icons.grid_view),
                                label: Text(
                                  english ? 'All products' : 'كل المنتجات',
                                  style: TextStyle(
                                    fontFamily: fontFamily.isNotEmpty
                                        ? fontFamily
                                        : null,
                                  ),
                                ),
                                style: ElevatedButton.styleFrom(
                                  backgroundColor: buttonBgColor,
                                  foregroundColor: buttonFgColor,
                                  padding: const EdgeInsets.symmetric(
                                    vertical: 14,
                                  ),
                                ),
                              ),
                              Align(
                                alignment: AlignmentDirectional.centerEnd,
                                child: TextButton.icon(
                                  onPressed: _refreshing ? null : _reload,
                                  icon: _refreshing
                                      ? const SizedBox.square(
                                          dimension: 18,
                                          child: CircularProgressIndicator(
                                            strokeWidth: 2,
                                          ),
                                        )
                                      : const Icon(Icons.refresh, size: 18),
                                  label: Text(english ? 'Refresh' : 'تحديث'),
                                ),
                              ),
                              for (final b in orphan)
                                Text(
                                  'تعذّر ربط البانر ${b['id']} بالقسم ${_section(b)}',
                                ),
                              _footer(bundle),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}
