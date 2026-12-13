class ProductModel {
  final String id;
  final String slug;
  final String sku;
  final String nameAr;
  final String? nameEn;
  final String? shortDescriptionAr;
  final String? descriptionAr;
  final String? mainImageUrl;
  final List<String> galleryUrls;
  final double basePrice;
  final double? salePrice;
  final int stockQuantity;
  final bool manageStock;
  final bool isFeatured;
  final String? textColor;
  final String? fontFamily;

  const ProductModel({
    required this.id,
    required this.slug,
    required this.sku,
    required this.nameAr,
    this.nameEn,
    this.shortDescriptionAr,
    this.descriptionAr,
    this.mainImageUrl,
    this.galleryUrls = const [],
    required this.basePrice,
    this.salePrice,
    required this.stockQuantity,
    this.manageStock = true,
    this.isFeatured = false,
    this.textColor,
    this.fontFamily,
  });

  double get effectivePrice {
    if (salePrice != null && salePrice! > 0 && salePrice! < basePrice) {
      return salePrice!;
    }
    return basePrice;
  }

  bool get hasDiscount =>
      salePrice != null && salePrice! > 0 && salePrice! < basePrice;

  bool get isInStock => !manageStock || stockQuantity > 0;

  List<String> get allImages {
    final list = <String>[];
    if (mainImageUrl != null && mainImageUrl!.trim().isNotEmpty) {
      list.add(mainImageUrl!.trim());
    }
    for (final url in galleryUrls) {
      final trimmed = url.trim();
      if (trimmed.isNotEmpty && !list.contains(trimmed)) {
        list.add(trimmed);
      }
    }
    return list;
  }

  static double _parseDouble(dynamic value, {double fallback = 0.0}) {
    if (value == null) return fallback;
    if (value is num) return value.toDouble();
    return double.tryParse(value.toString().replaceAll(',', '').trim()) ?? fallback;
  }

  static double? _parseNullableDouble(dynamic value) {
    if (value == null) return null;
    if (value is num) {
      final d = value.toDouble();
      return d > 0 ? d : null;
    }
    final parsed = double.tryParse(value.toString().replaceAll(',', '').trim());
    if (parsed == null || parsed <= 0) return null;
    return parsed;
  }

  static int _parseInt(dynamic value, {int fallback = 0}) {
    if (value == null) return fallback;
    if (value is int) return value;
    if (value is num) return value.toInt();
    return int.tryParse(value.toString().trim()) ?? fallback;
  }

  static bool _parseBool(dynamic value, {bool fallback = false}) {
    if (value == null) return fallback;
    if (value is bool) return value;
    final s = value.toString().trim().toLowerCase();
    if (s == 'true' || s == '1' || s == 'yes') return true;
    if (s == 'false' || s == '0' || s == 'no') return false;
    return fallback;
  }

  static String? _parseNullableString(dynamic value) {
    if (value == null) return null;
    final s = value.toString().trim();
    return s.isEmpty ? null : s;
  }

  static String? _cleanHtml(dynamic raw) {
    if (raw == null) return null;
    final text = raw
        .toString()
        .replaceAll(RegExp(r'<br\s*/?>', caseSensitive: false), '\n')
        .replaceAll(RegExp(r'</p\s*>', caseSensitive: false), '\n')
        .replaceAll(RegExp(r'<[^>]*>'), '')
        .replaceAll('&nbsp;', ' ')
        .replaceAll('&amp;', '&')
        .replaceAll('&quot;', '"')
        .replaceAll('&#39;', "'")
        .replaceAll('&lt;', '<')
        .replaceAll('&gt;', '>')
        .replaceAll(RegExp(r'\n{3,}'), '\n\n')
        .trim();
    return text.isEmpty ? null : text;
  }

  static List<String> _parseStringList(dynamic value) {
    if (value == null) return const [];
    if (value is List) {
      return value
          .map((e) => e?.toString().trim() ?? '')
          .where((e) => e.isNotEmpty)
          .toList();
    }
    return const [];
  }

  factory ProductModel.fromJson(Map<String, dynamic> json) {
    return ProductModel(
      id: (json['id'] ?? '').toString(),
      slug: (json['slug'] ?? '').toString(),
      sku: (json['sku'] ?? '').toString(),
      nameAr: (json['name_ar'] ?? json['nameAr'] ?? 'منتج بدون اسم').toString(),
      nameEn: _parseNullableString(json['name_en'] ?? json['nameEn']),
      shortDescriptionAr: _cleanHtml(
        json['short_description_ar'] ?? json['shortDescriptionAr'],
      ),
      descriptionAr: _cleanHtml(
        json['description_ar'] ?? json['descriptionAr'],
      ),
      mainImageUrl: _parseNullableString(
        json['main_image_url'] ?? json['mainImageUrl'] ?? json['image_url'],
      ),
      galleryUrls: _parseStringList(
        json['gallery_urls'] ?? json['galleryUrls'],
      ),
      basePrice: _parseDouble(
        json['base_price'] ?? json['basePrice'] ?? json['price'],
      ),
      salePrice: _parseNullableDouble(
        json['sale_price'] ?? json['salePrice'],
      ),
      stockQuantity: _parseInt(
        json['stock_quantity'] ?? json['stockQuantity'],
      ),
      manageStock: _parseBool(
        json['manage_stock'] ?? json['manageStock'],
        fallback: true,
      ),
      isFeatured: _parseBool(
        json['is_featured'] ?? json['isFeatured'],
      ),
      textColor: _parseNullableString(
        json['text_color'] ?? json['textColor'],
      ),
      fontFamily: _parseNullableString(
        json['font_family'] ?? json['fontFamily'],
      ),
    );
  }
}

class ProductsPageResult {
  final List<ProductModel> items;
  final int page;
  final int limit;
  final int total;

  const ProductsPageResult({
    required this.items,
    required this.page,
    required this.limit,
    required this.total,
  });
}
