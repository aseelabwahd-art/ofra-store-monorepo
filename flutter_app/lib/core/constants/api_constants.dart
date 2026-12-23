enum AppCurrency {
  yer('YER', 'ر.ي', 'الريال اليمني'),
  sar('SAR', 'ر.س', 'الريال السعودي'),
  usd('USD', '\$', 'الدولار الأمريكي');

  final String code;
  final String symbol;
  final String labelAr;

  const AppCurrency(this.code, this.symbol, this.labelAr);

  static AppCurrency fromCode(String? code) {
    return AppCurrency.values.firstWhere(
      (c) => c.code.toUpperCase() == (code ?? 'YER').toUpperCase(),
      orElse: () => AppCurrency.yer,
    );
  }
}

class ApiConstants {
  ApiConstants._();

  static const String _configuredBaseUrl = String.fromEnvironment(
    'OFRA_API_BASE_URL',
    defaultValue: 'https://api.ofrastore.com',
  );
  static final String baseUrl = _apiOrigin(_configuredBaseUrl);
  static const String productsEndpoint = '/api/products';
  static const String ordersEndpoint = '/api/orders';
  static const String settingsEndpoint = '/api/settings';

  static String _apiOrigin(String value) {
    final uri = Uri.tryParse(value.trim());
    if (uri == null ||
        uri.scheme != 'https' ||
        uri.host.isEmpty ||
        uri.userInfo.isNotEmpty ||
        (uri.path.isNotEmpty && uri.path != '/') ||
        uri.hasQuery ||
        uri.hasFragment) {
      throw StateError(
        'OFRA_API_BASE_URL must be an HTTPS origin without a path.',
      );
    }
    return uri.origin;
  }

  // أسعار صرف احتياطية (Fallback) مطابقة لافتراضات الـ Worker
  static const double sarRate = 140.0;
  static const double usdRate = 530.0;

  static double sanaaShippingYer = 1500.0;
  static double governoratesShippingYer = 3500.0;

  static void updateShipping(Map settings) {
    final sanaa =
        settings['sanaa_shipping_yer'] ??
        settings['shipping_sanaa_yer'] ??
        settings['sanaa_yer'];
    final other =
        settings['governorates_shipping_yer'] ??
        settings['shipping_other_yer'] ??
        settings['other_yer'];
    sanaaShippingYer = double.tryParse('$sanaa') ?? 1500;
    governoratesShippingYer = double.tryParse('$other') ?? 3500;
    if (!sanaaShippingYer.isFinite || sanaaShippingYer < 0) {
      sanaaShippingYer = 1500;
    }
    if (!governoratesShippingYer.isFinite || governoratesShippingYer < 0) {
      governoratesShippingYer = 3500;
    }
  }

  // أسعار صرف ديناميكية يتم تحديثها من /api/storefront أو /api/settings
  static double? _runtimeSarRate;
  static double? _runtimeUsdRate;

  static double get effectiveSarRate =>
      (_runtimeSarRate != null && _runtimeSarRate! > 0)
      ? _runtimeSarRate!
      : sarRate;

  static double get effectiveUsdRate =>
      (_runtimeUsdRate != null && _runtimeUsdRate! > 0)
      ? _runtimeUsdRate!
      : usdRate;

  static void updateExchangeRates({double? sar, double? usd}) {
    if (sar != null && sar > 0) {
      _runtimeSarRate = sar;
    }
    if (usd != null && usd > 0) {
      _runtimeUsdRate = usd;
    }
  }

  static void resetExchangeRates() {
    _runtimeSarRate = null;
    _runtimeUsdRate = null;
  }

  static const List<String> governorates = [
    'أمانة العاصمة',
    'صنعاء',
    'عدن',
    'تعز',
    'إب',
    'الحديدة',
    'حضرموت',
    'ذمار',
    'مأرب',
    'عمران',
    'صعدة',
    'الضالع',
    'لحج',
    'أبين',
    'شبوة',
    'المهرة',
    'الجوف',
    'ريمة',
    'المحويت',
    'حجة',
    'البيضاء',
    'سقطرى',
  ];

  static bool isSanaaOrCapital(String governorate) {
    final g = governorate.trim();
    return g == 'صنعاء' || g == 'أمانة العاصمة';
  }

  static double convertFromYer(
    double yerAmount,
    AppCurrency currency, {
    double? sarRateOverride,
    double? usdRateOverride,
  }) {
    final sar = (sarRateOverride != null && sarRateOverride > 0)
        ? sarRateOverride
        : effectiveSarRate;
    final usd = (usdRateOverride != null && usdRateOverride > 0)
        ? usdRateOverride
        : effectiveUsdRate;

    switch (currency) {
      case AppCurrency.sar:
        return double.parse((yerAmount / sar).toStringAsFixed(2));
      case AppCurrency.usd:
        return double.parse((yerAmount / usd).toStringAsFixed(2));
      case AppCurrency.yer:
        return yerAmount.roundToDouble();
    }
  }

  static String formatPriceFromYer(
    double yerAmount,
    AppCurrency currency, {
    double? sarRateOverride,
    double? usdRateOverride,
  }) {
    switch (currency) {
      case AppCurrency.sar:
        final val = convertFromYer(
          yerAmount,
          currency,
          sarRateOverride: sarRateOverride,
          usdRateOverride: usdRateOverride,
        );
        return '${val.toStringAsFixed(2)} ${currency.symbol}';
      case AppCurrency.usd:
        final val = convertFromYer(
          yerAmount,
          currency,
          sarRateOverride: sarRateOverride,
          usdRateOverride: usdRateOverride,
        );
        return '${currency.symbol}${val.toStringAsFixed(2)}';
      case AppCurrency.yer:
        final rounded = yerAmount.round();
        final formatted = rounded.toString().replaceAllMapped(
          RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))'),
          (m) => '${m[1]},',
        );
        return '$formatted ${currency.symbol}';
    }
  }
}
