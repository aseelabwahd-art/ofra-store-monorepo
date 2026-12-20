part of 'storefront_home_screen.dart';

String? whatsappLink(String value) {
  final input = value.trim();
  final uri = Uri.tryParse(input.contains('://') ? input : 'https://$input');
  final host = uri?.host.toLowerCase();
  final short = host == 'wa.me' || host == 'www.wa.me';
  final send =
      host == 'api.whatsapp.com' ||
      host == 'web.whatsapp.com' ||
      host == 'whatsapp.com' ||
      host == 'www.whatsapp.com';
  if (short && uri!.path.startsWith('/message/')) {
    return uri.replace(scheme: 'https', host: 'wa.me').toString();
  }
  if (!short && !send && !RegExp(r'^[+0-9().\s-]+$').hasMatch(input)) {
    return null;
  }
  final number = short
      ? uri!.path
      : send
      ? uri!.queryParameters['phone'] ?? ''
      : input;
  final digits = number
      .replaceAll(RegExp('[^0-9]'), '')
      .replaceFirst(RegExp('^00'), '');
  if (digits.isEmpty) return null;
  final message = short || send ? uri?.queryParameters['text'] : null;
  return Uri.https(
    'wa.me',
    '/$digits',
    message == null ? null : {'text': message},
  ).toString();
}

extension _StoreInfo on _StorefrontHomeScreenState {
  void _menu(StorefrontBundle bundle) {
    final path = <_Row>[];
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, update) {
          void close(VoidCallback action) {
            Navigator.pop(ctx);
            action();
          }

          return FractionallySizedBox(
            heightFactor: .85,
            child: SafeArea(
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  Row(
                    children: [
                      IconButton(
                        tooltip: 'رجوع',
                        icon: const Icon(Icons.arrow_back),
                        onPressed: () {
                          if (path.isEmpty) {
                            Navigator.pop(ctx);
                          } else {
                            update(() {
                              path.removeLast();
                            });
                          }
                        },
                      ),
                      IconButton(
                        tooltip: 'الرئيسية',
                        icon: const Icon(Icons.home_outlined),
                        onPressed: () {
                          Navigator.of(ctx).popUntil((route) => route.isFirst);
                          if (scroll.hasClients) scroll.jumpTo(0);
                        },
                      ),
                    ],
                  ),
                  if (path.isNotEmpty) ...[
                    Text(
                      _name(path.last),
                      style: Theme.of(ctx).textTheme.titleLarge,
                    ),
                    for (final c in bundle.children(rowId(path.last)))
                      ListTile(
                        title: Text(_name(c)),
                        trailing: const Icon(Icons.chevron_left),
                        onTap: () {
                          if (bundle.children(rowId(c)).isEmpty) {
                            close(() => _collection(bundle, 'category', c));
                          } else {
                            update(() => path.add(c));
                          }
                        },
                      ),
                  ] else ...[
                    ListTile(
                      leading: const Icon(Icons.category_outlined),
                      title: const Text('فئات المنتجات'),
                      onTap: () =>
                          update(() => path.add({'title_ar': 'فئات المنتجات'})),
                    ),
                    for (final sec in bundle.sections)
                      ListTile(
                        leading: const Icon(Icons.grid_view),
                        title: Text(_name(sec)),
                        onTap: () =>
                            close(() => _collection(bundle, 'section', sec)),
                      ),
                    ExpansionTile(
                      leading: const Icon(Icons.info_outline),
                      title: const Text('عن المتجر'),
                      children: _about(bundle),
                    ),
                    ExpansionTile(
                      leading: const Icon(Icons.support_agent),
                      title: const Text('تواصل معنا'),
                      children: [
                        _channels(bundle.settings) ??
                            const Text("لم تُضف روابط بعد"),
                      ],
                    ),
                    ListTile(
                      leading: const Icon(Icons.person_outline),
                      title: const Text('حسابي'),
                      onTap: () => close(_account),
                    ),
                  ],
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  void _account() {
    Future<_Row>? profile;
    Navigator.push(
      context,
      _storeRoute(
        'account',
        builder: (ctx) => Consumer(
          builder: (_, ref, _) {
            final auth = ref.watch(authViewModelProvider);
            if (auth.step != AuthStep.authenticated) {
              profile = null;
              return PhoneOtpScreen(
                onAuthenticatedOrGuest: () {
                  if (ref.read(authViewModelProvider).step == AuthStep.guest) {
                    Navigator.pop(ctx);
                  }
                },
              );
            }
            return Scaffold(
              appBar: AppBar(
                title: const Text('حسابي'),
                actions: [
                  TextButton(
                    onPressed: () {
                      profile = null;
                      ref.read(authViewModelProvider.notifier).signOut();
                    },
                    child: const Text(
                      'تسجيل الخروج',
                      style: TextStyle(color: Colors.white),
                    ),
                  ),
                ],
              ),
              body: (auth.user?.phone ?? '').isEmpty
                  ? ListView(
                      padding: const EdgeInsets.all(20),
                      children: [
                        ListTile(
                          leading: const Icon(Icons.account_circle_outlined),
                          title: const Text('البريد الإلكتروني'),
                          subtitle: Text(auth.user?.email ?? ''),
                        ),
                        if (auth.user?.name case final String name
                            when name.isNotEmpty)
                          ListTile(
                            title: const Text('الاسم الكامل'),
                            subtitle: Text(name),
                          ),
                        if (auth.user?.contactPhone case final String number
                            when number.isNotEmpty)
                          ListTile(
                            title: const Text('رقم التواصل'),
                            subtitle: Text(
                              number,
                              textDirection: TextDirection.ltr,
                            ),
                          ),
                        const Divider(),
                        const Text(
                          'للاطلاع على طلباتك وعناوينك، سجّل الدخول برقم الهاتف المستخدم عند الطلب.',
                        ),
                      ],
                    )
                  : FutureBuilder<_Row>(
                      future: profile ??= loadAccount(
                        ref.read(dioProvider),
                        ref.read(authRepositoryProvider),
                      ),
                      builder: (_, snap) {
                        if (snap.hasError) {
                          return const Center(
                            child: Text(
                              'تعذّر تحميل الحساب، يرجى تسجيل الدخول مجدداً.',
                            ),
                          );
                        }
                        if (!snap.hasData) {
                          return const Center(
                            child: CircularProgressIndicator(),
                          );
                        }
                        final data = snap.requireData;
                        final orders = (data['orders'] as List).cast<_Row>();
                        final addresses = (data['addresses'] as List)
                            .cast<_Row>();
                        return ListView(
                          padding: const EdgeInsets.all(16),
                          children: [
                            Text(data['email'] ?? 'البريد غير مسجل'),
                            const Divider(),
                            const Text('جميع الطلبات'),
                            if (orders.isEmpty) const Text('لا توجد طلبات'),
                            for (final order in orders)
                              ListTile(
                                title: Text(
                                  _text(order, ['order_number', 'id']),
                                ),
                                subtitle: Text(
                                  _text(order, ['order_status', 'status']),
                                ),
                              ),
                            const Divider(),
                            const Text('عناويني'),
                            if (addresses.isEmpty) const Text('لا توجد عناوين'),
                            for (final address in addresses)
                              ListTile(
                                title: Text(
                                  _text(
                                    address,
                                    ['full_address'],
                                    [
                                      address['governorate'],
                                      address['city'],
                                      address['street'],
                                    ].whereType<String>().join('، '),
                                  ),
                                ),
                              ),
                          ],
                        );
                      },
                    ),
            );
          },
        ),
      ),
    );
  }

  List<Widget> _about(StorefrontBundle bundle) {
    final s = bundle.settings;
    final address = _text(s, ['address_ar', 'address_en']);
    final about = _text(s, [
      'footer_about_ar',
      'footer_about_en',
      'store_description_ar',
      'store_description_en',
      'description_ar',
    ]);
    return [
      Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          SizedBox.square(
            dimension: 40,
            child: _picture(
              _text(s, ['footer_store_icon_url', 'logo_url']),
              Icons.storefront,
              contain: true,
            ),
          ),
          const SizedBox(width: 10),
          Flexible(
            child: Text(
              _text(s, ['store_name_ar', 'store_name_en'], 'أوفرا ستور'),
              style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
            ),
          ),
        ],
      ),
      if (address.isNotEmpty) Text(address),
      if (about.isNotEmpty)
        Padding(
          padding: const EdgeInsets.all(10),
          child: Text(about, textAlign: TextAlign.center),
        ),
      for (final policy in bundle.policies)
        TextButton(
          onPressed: () => _openPolicy(policy),
          child: Text(_name(policy)),
        ),
    ];
  }

  void _openPolicy(_Row policy) {
    Navigator.push(
      context,
      _storeRoute(
        'policy',
        builder: (_) => Scaffold(
          appBar: AppBar(title: Text(_name(policy))),
          body: ListView(
            padding: const EdgeInsets.all(20),
            children: [
              SelectableText(
                _text(policy, [
                  'content_ar',
                  'content_en',
                  'content',
                ], 'المحتوى غير متاح'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget? _channels(
    _Row settings, {
    bool social = false,
    bool inFooter = false,
  }) {
    final types = <String>{};
    final outline = BoxDecoration(
      border: Border.all(color: const Color(0x73C6A15B)),
      borderRadius: BorderRadius.circular(social ? 9 : 8),
    );
    final buttons = <Widget>[];
    final seen = <String>{};
    void add(String type, String value, String label) {
      if (value.isEmpty) return;
      final digits = value.replaceAll(RegExp(r'[^0-9]'), '');
      final url = switch (type) {
        'phone' when value.startsWith('tel:') => value,
        'phone' => 'tel:${value.startsWith('+') ? '+' : ''}$digits',
        'whatsapp' => whatsappLink(value),
        'email' when value.startsWith('mailto:') => value,
        'email' => Uri(scheme: 'mailto', path: value).toString(),
        'location' =>
          value.startsWith('http')
              ? value
              : 'https://www.google.com/maps/search/?api=1&query=${Uri.encodeComponent(value)}',
        _ => value,
      };
      if (url == null || !seen.add(url)) return;
      types.add(type);
      final size = inFooter ? 18.0 : 25.0;
      final icon = social || type == 'whatsapp'
          ? Builder(
              builder: (context) => SvgPicture.asset(
                'assets/social/$type.svg',
                width: size,
                height: size,
                colorFilter: ColorFilter.mode(
                  IconTheme.of(context).color ?? Colors.white,
                  BlendMode.srcIn,
                ),
              ),
            )
          : Icon(switch (type) {
              'phone' => Icons.phone,
              'email' => Icons.email_outlined,
              'location' => Icons.location_on_outlined,
              _ => Icons.alternate_email,
            });
      if (social) {
        buttons.add(
          Tooltip(
            message: label,
            child: InkWell(
              onTap: () => _external(url),
              child: Container(
                width: 34,
                height: 34,
                decoration: outline,
                alignment: Alignment.center,
                child: icon,
              ),
            ),
          ),
        );
        return;
      }
      final title = label.isNotEmpty && label != type
          ? label
          : switch (type) {
              'whatsapp' => 'واتساب',
              'phone' => 'الهاتف',
              'email' => 'البريد',
              'location' => 'الموقع',
              _ => type,
            };
      if (inFooter) {
        buttons.add(
          InkWell(
            onTap: () => _external(url),
            child: Container(
              decoration: outline,
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  SizedBox.square(dimension: size, child: icon),
                  const SizedBox(width: 6),
                  Flexible(
                    child: Text(
                      title,
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
        return;
      }
      buttons.add(
        InkWell(
          onTap: () => _external(url),
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 48),
            child: Row(
              children: [
                SizedBox.square(dimension: 26, child: icon),
                const SizedBox(width: 12),
                Expanded(child: Text(title)),
              ],
            ),
          ),
        ),
      );
    }

    if (social) {
      final links = _asMap(settings['social_links']);
      const platforms = {
        'facebook': 'Facebook',
        'instagram': 'Instagram',
        'tiktok': 'TikTok',
        'snapchat': 'Snapchat',
        'youtube': 'YouTube',
        'x': 'X',
      };
      for (final entry in platforms.entries) {
        final raw =
            links[entry.key] ?? (entry.key == 'x' ? links['twitter'] : null);
        final value = raw is Map
            ? _text(_asMap(raw), ['url', 'link'])
            : raw?.toString().trim() ?? '';
        if (value.isEmpty) continue;
        final url = Uri.tryParse(value)?.hasScheme == false
            ? 'https://${value.replaceFirst(RegExp(r'^//'), '')}'
            : value;
        final uri = Uri.tryParse(url);
        if (uri != null &&
            (uri.scheme == 'https' || uri.scheme == 'http') &&
            uri.host.isNotEmpty) {
          add(entry.key, uri.toString(), entry.value);
        }
      }
    } else {
      final channels = settings['customer_service_channels'];
      if (channels is List) {
        for (final item in channels) {
          final c = _asMap(item);
          add(
            _text(c, ['type']).toLowerCase(),
            _text(c, ['value']),
            _text(c, ['label', 'title_ar', 'title']),
          );
        }
      }
      // Legacy fields mirror the first channel of each type.
      if (!types.contains('whatsapp')) {
        add(
          'whatsapp',
          _text(settings, ['contact_whatsapp', 'whatsapp_number']),
          'واتساب',
        );
      }
      if (!types.contains('phone')) {
        add('phone', _text(settings, ['contact_phone']), 'هاتف');
      }
      if (!types.contains('email')) {
        add('email', _text(settings, ['contact_email']), 'مراسلة المتجر');
      }
      if (!types.contains('location')) {
        final address = _text(settings, ['address_ar', 'address_en']);
        add(
          'location',
          _text(settings, ['location_map_url'], address),
          address.isEmpty ? 'الموقع والخريطة' : address,
        );
      }
    }
    if (buttons.isEmpty) return null;
    return inFooter
        ? Wrap(spacing: 6, runSpacing: 6, children: buttons)
        : Column(children: buttons);
  }

  Widget _footer(StorefrontBundle bundle) {
    final s = bundle.settings;
    final options = _asMap(_asMap(s['social_links'])['__storefront']);
    final color = _parseColor(s['footer_text_color'], Colors.white);
    final name = _text(s, ['store_name_ar', 'store_name_en'], 'أوفرا ستور');
    final icon = _text(s, ['footer_store_icon_url', 'logo_url']);
    final about = _text(s, [
      'footer_about_ar',
      'footer_about_en',
      'store_description_ar',
      'store_description_en',
      'description_ar',
    ]);
    final policies = bundle.policies.where(
      (p) => p['is_active'] != false && p['show_in_footer'] != false,
    );
    final contacts = _channels(s, inFooter: true);
    final social = _channels(s, social: true, inFooter: true);
    const heading = TextStyle(fontWeight: FontWeight.bold, fontSize: 16);
    Widget group(String title, Widget content) => Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(title, style: heading),
        const SizedBox(height: 6),
        content,
      ],
    );
    final groups = [
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              if (icon.isNotEmpty) ...[
                Container(
                  width: 32,
                  height: 32,
                  padding: const EdgeInsets.all(2),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: _picture(icon, Icons.storefront, contain: true),
                ),
                const SizedBox(width: 8),
              ],
              Expanded(child: Text(name, style: heading)),
            ],
          ),
          if (about.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(
                about,
                style: TextStyle(color: color.withValues(alpha: .88)),
              ),
            ),
        ],
      ),
      if (policies.isNotEmpty)
        group(
          english ? 'Policies' : 'السياسات',
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              for (final p in policies)
                InkWell(
                  onTap: () => _openPolicy(p),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 3),
                    child: Row(
                      children: [
                        const Text('•  '),
                        Flexible(child: Text(_name(p))),
                      ],
                    ),
                  ),
                ),
            ],
          ),
        ),
      if (contacts != null)
        group(english ? 'Customer service' : 'خدمة العملاء', contacts),
      if (social != null) group(english ? 'Follow us' : 'تابعنا', social),
    ];
    return Container(
      key: const ValueKey('store-footer'),
      margin: const EdgeInsets.only(top: 14),
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: _parseColor(s['footer_bg_color'], const Color(0xff0D0D0D)),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: const Color(0x59C6A15B)),
      ),
      child: IconTheme(
        data: IconThemeData(color: color, size: 18),
        child: DefaultTextStyle(
          style: DefaultTextStyle.of(context).style
              .copyWith(color: color, fontSize: 12.5, height: 1.5),
          child: Column(
            children: [
              LayoutBuilder(
                builder: (_, bounds) {
                  // Match admin.css .footer-preview-grid: minmax(220px, 1fr).
                  const gap = 16.0;
                  final columns = ((bounds.maxWidth + gap) / (220 + gap))
                      .floor()
                      .clamp(1, groups.length);
                  final width =
                      (bounds.maxWidth - gap * (columns - 1)) / columns;
                  return Wrap(
                    spacing: gap,
                    runSpacing: gap,
                    children: [
                      for (final child in groups)
                        SizedBox(width: width, child: child),
                    ],
                  );
                },
              ),
              const Divider(height: 32, color: Color(0x59C6A15B)),
              Text(
                _text(options, ['subscribe'], 'اشترك في النشرة البريدية'),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 8),
              ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 420),
                child: _Subscribe(
                  dio: ref.read(dioProvider),
                  buttonStyle: TextButton.styleFrom(
                    backgroundColor: _parseColor(
                      _controls['ctrl_subscribe_bg'],
                      const Color(0xff111111),
                    ),
                    foregroundColor: _parseColor(
                      _controls['ctrl_subscribe_text'],
                      Colors.white,
                    ),
                    textStyle: TextStyle(
                      fontFamily: _controls['ctrl_subscribe_font']?.toString(),
                    ),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(8),
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Text('جميع الحقوق محفوظة © $name', textAlign: TextAlign.center),
            ],
          ),
        ),
      ),
    );
  }
}

class _Subscribe extends StatefulWidget {
  final Dio dio;
  final ButtonStyle buttonStyle;
  const _Subscribe({required this.dio, required this.buttonStyle});
  @override
  State<_Subscribe> createState() => _SubscribeState();
}

class _SubscribeState extends State<_Subscribe> {
  final email = TextEditingController();
  bool busy = false;
  String? message;

  Future<void> submit() async {
    if (busy) return;
    final value = email.text.trim();
    if (value.length > 254 ||
        !RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(value)) {
      setState(() => message = 'أدخل بريداً صالحاً');
      return;
    }
    setState(() {
      busy = true;
      message = null;
    });
    try {
      final res = await widget.dio.post(
        '$storeReadUrl/rest/v1/rpc/ofra_subscribe',
        options: Options(headers: {'apikey': storeReadKey}),
        data: {'p_email': value.toLowerCase()},
      );
      if (res.data['ok'] != true) {
        throw StateError(res.data['error'] ?? 'تعذر الاشتراك');
      }
      if (mounted) {
        email.clear();
        message = 'تم تسجيل اشتراكك في النشرة البريدية.';
      }
    } catch (error) {
      final status = error is DioException ? error.response?.statusCode : null;
      message = switch (status) {
        400 => 'أدخل بريداً إلكترونياً صالحاً.',
        429 => 'يرجى الانتظار قبل إعادة المحاولة.',
        404 => 'خدمة الاشتراك غير متاحة حالياً.',
        _ => 'تعذر الاشتراك، تحقق من الاتصال وحاول لاحقاً.',
      };
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  void dispose() {
    email.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Column(
    children: [
      TextField(
        controller: email,
        enabled: !busy,
        keyboardType: TextInputType.emailAddress,
        textDirection: TextDirection.ltr,
        onSubmitted: (_) => submit(),
        style: const TextStyle(color: Colors.black87),
        decoration: InputDecoration(
          filled: true,
          fillColor: Colors.white,
          hintText: 'البريد الإلكتروني',
          suffixIcon: Padding(
            padding: const EdgeInsets.all(4),
            child: TextButton(
              style: widget.buttonStyle,
              onPressed: busy ? null : submit,
              child: const Text('اشتراك'),
            ),
          ),
        ),
      ),
      if (message != null) Text(message!),
    ],
  );
}
