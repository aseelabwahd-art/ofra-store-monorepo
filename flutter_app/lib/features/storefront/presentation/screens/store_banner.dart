part of 'storefront_home_screen.dart';

String _section(_Row b) =>
    (b['section_id'] ?? b['home_section_id'] ?? '').toString().trim();

extension _Banners on _StorefrontHomeScreenState {
  Widget _banner(_Row b, StorefrontBundle bundle, String font) {
    final mobile = MediaQuery.sizeOf(context).width < 700;
    final main = _text(b, [
      if (mobile) 'mobile_image_url',
      'desktop_image_url',
      'image_url',
      'mobile_image_url',
    ]);
    final urls = {if (main.isNotEmpty) main};
    for (final key in ['gallery_images', 'images', 'extra_images']) {
      final images = b[key];
      if (images is List) {
        for (final item in images) {
          final url = item is Map
              ? _text(_Row.from(item), ['url', 'src', 'image_url'])
              : item?.toString().trim() ?? '';
          if (url.isNotEmpty) urls.add(url);
        }
      }
    }
    final title = _text(b, ['title_ar', 'title_en', 'title', 'name_ar']);
    final target = _text(b, ['target_type']);
    final value = _text(b, ['target_value', if (target == 'url') 'link_url']);
    final link = _text(b, ['link_url']);
    final seconds = int.tryParse('${b['slide_interval_sec']}');
    final interval = Duration(
      milliseconds:
          ((seconds == null
                      ? int.tryParse('${b['slide_interval_ms']}')
                      : seconds * 1000) ??
                  5000)
              .clamp(250, 86400000),
    );
    final swipe = b['slide_mode'] == 'swipe';
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(14),
        child: GestureDetector(
          onTap: target.isNotEmpty
              ? () => _navigate(bundle, target, value)
              : link.isEmpty
              ? null
              : () => _external(link),
          child: SizedBox(
            height: mobile ? 190 : 300,
            child: Stack(
              fit: StackFit.expand,
              children: [
                if (urls.isEmpty)
                  const Center(child: Text('لا توجد صورة للبانر'))
                else
                  BannerSlides(
                    key: ValueKey((b['id'], interval, swipe, urls.join('|'))),
                    urls: urls.toList(),
                    interval: interval,
                    swipe: swipe,
                  ),
                if (title.isNotEmpty)
                  Positioned(
                    bottom: 12,
                    left: 14,
                    right: 14,
                    child: IgnorePointer(
                      child: Text(
                        title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize:
                              double.tryParse('${b['title_font_size']}') ?? 20,
                          fontFamily: _text(b, [
                            'title_font_family',
                            'font_family',
                          ], font),
                          fontWeight: FontWeight.bold,
                          color: _parseColor(
                            b['title_color'] ?? b['text_color'],
                            Colors.white,
                          ),
                          shadows: const [Shadow(blurRadius: 5)],
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class BannerSlides extends StatefulWidget {
  final List<String> urls;
  final bool swipe;
  final Duration interval;
  const BannerSlides({
    super.key,
    required this.urls,
    required this.swipe,
    required this.interval,
  });
  @override
  State<BannerSlides> createState() => _BannerSlidesState();
}

class _BannerSlidesState extends State<BannerSlides> {
  late final PageController pages = PageController(
    initialPage: widget.urls.length * 1000,
  );
  int index = 0;
  Timer? timer;
  void schedule() {
    timer?.cancel();
    if (widget.urls.length < 2) return;
    timer = Timer(widget.interval, () {
      if (widget.swipe && pages.hasClients) {
        pages.nextPage(
          duration: const Duration(milliseconds: 320),
          curve: Curves.easeOut,
        );
      } else {
        setState(() => index = (index + 1) % widget.urls.length);
        schedule();
      }
    });
  }

  @override
  void initState() {
    super.initState();
    schedule();
  }

  @override
  void dispose() {
    timer?.cancel();
    pages.dispose();
    super.dispose();
  }

  final failures = <String, (int, Duration)>{};
  Widget image(int i) {
    final url = widget.urls[i % widget.urls.length];
    final previous = failures[url];
    if (previous != null &&
        WidgetsBinding.instance.currentSystemFrameTimeStamp < previous.$2) {
      return const Center(child: Text('تعذّر تحميل صورة البانر'));
    }
    return Image.network(
      widget.urls[i % widget.urls.length],
      fit: BoxFit.cover,
      gaplessPlayback: true,
      errorBuilder: (_, error, stack) {
        final count = ((previous?.$1 ?? 0) + 1).clamp(1, 6);
        failures[url] = (
          count,
          WidgetsBinding.instance.currentSystemFrameTimeStamp +
              Duration(seconds: 1 << count),
        );
        debugPrint('Banner: $error');
        return const Center(child: Text('تعذّر تحميل صورة البانر'));
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    if (!widget.swipe || widget.urls.length == 1) return image(index);
    return Listener(
      onPointerDown: (_) => timer?.cancel(),
      onPointerUp: (_) => schedule(),
      onPointerCancel: (_) => schedule(),
      child: NotificationListener<ScrollEndNotification>(
        onNotification: (_) {
          schedule();
          return false;
        },
        child: PageView.builder(
          controller: pages,
          scrollBehavior: ScrollConfiguration.of(context).copyWith(
            dragDevices: {
              ...ScrollConfiguration.of(context).dragDevices,
              PointerDeviceKind.mouse,
            },
          ),
          itemBuilder: (_, i) => image(i),
        ),
      ),
    );
  }
}
