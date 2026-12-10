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

  static const String baseUrl = 'https://ofra-store-api.aseelabwahd.workers.dev';
  static const String productsEndpoint = '/api/products';
  static const String ordersEndpoint = '/api/orders';

  static const double sarRate = 140.0;
  static const double usdRate = 530.0;

  static const double sanaaShippingYer = 1500.0;
  static const double governoratesShippingYer = 3500.0;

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
  ];

  static bool isSanaaOrCapital(String governorate) {
    final g = governorate.trim();
    return g.contains('صنعاء') || g.contains('أمانة العاصمة');
  }

  static String formatPriceFromYer(double yerAmount, AppCurrency currency) {
    switch (currency) {
      case AppCurrency.sar:
        final val = yerAmount / sarRate;
        return '${val.toStringAsFixed(2)} ${currency.symbol}';
      case AppCurrency.usd:
        final val = yerAmount / usdRate;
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