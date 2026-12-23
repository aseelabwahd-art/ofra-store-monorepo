part of 'storefront_home_screen.dart';

String _section(_Row b) =>
    (b['section_id'] ?? b['home_section_id'] ?? '').toString().trim();

String _bannerPosition(_Row b) =>
    (b['position'] ?? b['placement'] ?? 'hero').toString().trim().toLowerCase();

extension _Banners on _StorefrontHomeScreenState {
  void _schedulePopupBanner(
    _Row? banner,
    StorefrontBundle bundle,
    String font,
  ) {
    if (banner == null || _popupBannerScheduled) return;
    _popupBannerScheduled = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      showDialog<void>(
        context: context,
        builder: (dialogContext) => Dialog(
          child: ConstrainedBox(
            constraints: BoxConstraints(
              maxHeight: MediaQuery.sizeOf(dialogContext).height * .9,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Align(
                  alignment: AlignmentDirectional.centerEnd,
                  child: IconButton(
                    tooltip: english ? 'Close' : 'إغلاق',
                    onPressed: () => Navigator.pop(dialogContext),
                    icon: const Icon(Icons.close),
                  ),
                ),
                Flexible(
                  child: SingleChildScrollView(
                    child: _banner(banner, bundle, font),
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    });
  }

  Widget _banner(_Row b, StorefrontBundle bundle, String font) => LayoutBuilder(
    builder: (_, bounds) => _responsiveBanner(bounds.maxWidth, b, bundle, font),
  );

  Widget _responsiveBanner(
    double width,
    _Row b,
    StorefrontBundle bundle,
    String font,
  ) {
    final mobile = width < 700;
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
    final videoUrl = b['media_type'] == 'video' ? _text(b, ['video_url']) : '';
    if (urls.isEmpty && title.isEmpty && videoUrl.isEmpty) {
      return const SizedBox.shrink();
    }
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
    final general = _section(b).isEmpty;
    return Padding(
      padding: general ? EdgeInsets.zero : const EdgeInsets.only(bottom: 14),
      child: ClipRRect(
        borderRadius: general ? BorderRadius.zero : BorderRadius.circular(14),
        child: GestureDetector(
          onTap: videoUrl.isNotEmpty
              ? null
              : target.isNotEmpty
              ? () => _navigate(bundle, target, value)
              : link.isEmpty
              ? null
              : () => _external(link),
          child: videoUrl.isNotEmpty
              ? Stack(
                  children: [
                    _BannerVideo(url: videoUrl),
                    if (target.isNotEmpty || link.isNotEmpty)
                      PositionedDirectional(
                        end: 8,
                        bottom: 40,
                        child: IconButton.filled(
                          tooltip: english ? 'View details' : 'عرض التفاصيل',
                          onPressed: target.isNotEmpty
                              ? () => _navigate(bundle, target, value)
                              : () => _external(link),
                          icon: const Icon(Icons.open_in_new),
                        ),
                      ),
                  ],
                )
              : urls.isEmpty
              ? Text(title, textAlign: TextAlign.center)
              : SizedBox(
                  width: double.infinity,
                  child: Stack(
                    fit: StackFit.passthrough,
                    children: [
                      BannerSlides(
                        key: ValueKey((
                          b['id'],
                          interval,
                          swipe,
                          urls.join('|'),
                        )),
                        urls: urls.toList(),
                        interval: interval,
                        swipe: swipe,
                      ),
                      if (title.isNotEmpty)
                        Positioned.fill(
                          bottom: 12,
                          left: 14,
                          right: 14,
                          child: IgnorePointer(
                            child: FittedBox(
                              alignment: AlignmentDirectional.bottomStart,
                              fit: BoxFit.scaleDown,
                              child: SizedBox(
                                width: (width - 28).clamp(0.0, width),
                                child: Text(
                                  title,
                                  style: TextStyle(
                                    fontSize:
                                        double.tryParse(
                                          '${b['title_font_size']}',
                                        ) ??
                                        20,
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

class _BannerVideo extends StatefulWidget {
  final String url;
  const _BannerVideo({required this.url});

  @override
  State<_BannerVideo> createState() => _BannerVideoState();
}

class _BannerVideoState extends State<_BannerVideo> {
  late final VideoPlayerController controller;
  Object? error;

  @override
  void initState() {
    super.initState();
    controller = VideoPlayerController.networkUrl(Uri.parse(widget.url));
    controller.addListener(_controllerChanged);
    controller
        .initialize()
        .then((_) {
          if (mounted) setState(() {});
        })
        .catchError((Object value) {
          if (mounted) setState(() => error = value);
        });
  }

  void _controllerChanged() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    controller.removeListener(_controllerChanged);
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (error != null) {
      return const AspectRatio(
        aspectRatio: 16 / 9,
        child: Center(child: Text('تعذّر تحميل فيديو البانر')),
      );
    }
    if (!controller.value.isInitialized) {
      return const AspectRatio(
        aspectRatio: 16 / 9,
        child: Center(child: CircularProgressIndicator()),
      );
    }
    return AspectRatio(
      aspectRatio: controller.value.aspectRatio,
      child: Stack(
        alignment: Alignment.bottomCenter,
        children: [
          VideoPlayer(controller),
          VideoProgressIndicator(controller, allowScrubbing: true),
          Positioned(
            right: 8,
            bottom: 12,
            child: IconButton.filled(
              onPressed: () => setState(() {
                controller.value.isPlaying
                    ? controller.pause()
                    : controller.play();
              }),
              icon: Icon(
                controller.value.isPlaying ? Icons.pause : Icons.play_arrow,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class BannerSlides extends StatefulWidget {
  final BoxFit fit;
  final List<String> urls;
  final bool swipe;
  final Duration interval;
  const BannerSlides({
    super.key,
    this.fit = BoxFit.contain,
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
  double? ratio;
  ImageStream? stream;
  late final ImageStreamListener listener = ImageStreamListener(
    (info, synchronous) {
      final next = info.image.width / info.image.height;
      info.dispose();
      if (ratio == next || !mounted) return;
      if (synchronous) {
        ratio = next;
      } else {
        setState(() => ratio = next);
      }
    },
    onError: (_, _) {}, // The visible Image handles errors and retries.
  );

  void measure() {
    stream?.removeListener(listener);
    stream = null;
    if (widget.fit != BoxFit.contain) return;
    // Share the decoded frame with Image.network, including cached slides.
    stream = NetworkImage(widget.urls[index]).resolve(ImageConfiguration.empty);
    stream!.addListener(listener);
  }

  void selectSlide(int page) {
    final next = page % widget.urls.length;
    if (next == index) return;
    setState(() {
      index = next;
      measure();
    });
  }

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
        selectSlide(index + 1);
        schedule();
      }
    });
  }

  @override
  void initState() {
    super.initState();
    measure();
    schedule();
  }

  @override
  void dispose() {
    timer?.cancel();
    stream?.removeListener(listener);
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
      fit: widget.fit,
      width: double.infinity,
      frameBuilder: (_, child, frame, _) => frame == null
          ? const Center(child: CircularProgressIndicator())
          : child,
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
    final slides = !widget.swipe || widget.urls.length == 1
        ? image(index)
        : carousel(context);
    if (widget.fit != BoxFit.contain) return slides;
    return LayoutBuilder(
      builder: (_, bounds) => AnimatedContainer(
        duration: const Duration(milliseconds: 230),
        curve: Curves.easeOut,
        height: ratio == null ? 96 : bounds.maxWidth / ratio!,
        child: slides,
      ),
    );
  }

  Widget carousel(BuildContext context) {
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
          onPageChanged: selectSlide,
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
