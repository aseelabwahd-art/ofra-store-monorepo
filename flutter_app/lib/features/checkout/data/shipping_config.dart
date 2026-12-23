double _shippingFee(dynamic value) {
  final parsed = value is num ? value.toDouble() : double.tryParse('$value');
  return parsed != null && parsed.isFinite && parsed >= 0 ? parsed : 0;
}

class ShippingArea {
  final String id;
  final String name;
  final double feeYer;
  final bool isActive;

  const ShippingArea({
    required this.id,
    required this.name,
    required this.feeYer,
    this.isActive = true,
  });

  factory ShippingArea.fromJson(Map raw) {
    return ShippingArea(
      id: (raw['id'] ?? raw['zone_id'] ?? '').toString().trim(),
      name: (raw['name'] ?? raw['title'] ?? raw['district'] ?? '')
          .toString()
          .trim(),
      feeYer: _shippingFee(
        raw['fee_yer'] ?? raw['shipping_yer'] ?? raw['price'],
      ),
      isActive:
          raw['is_active'] != false &&
          raw['is_active'] != 'false' &&
          raw['is_active'] != 0,
    );
  }
}

class ShippingGovernorate {
  final String name;
  final double feeYer;
  final bool isActive;
  final List<ShippingArea> areas;

  const ShippingGovernorate({
    required this.name,
    required this.feeYer,
    this.isActive = true,
    this.areas = const [],
  });

  factory ShippingGovernorate.fromJson(Map raw) {
    final areasRaw = raw['areas'] ?? raw['districts'] ?? raw['zones'];
    final areas = areasRaw is List
        ? areasRaw
              .whereType<Map>()
              .map(ShippingArea.fromJson)
              .where((area) => area.id.isNotEmpty && area.name.isNotEmpty)
              .toList()
        : <ShippingArea>[];
    return ShippingGovernorate(
      name: (raw['governorate'] ?? raw['name'] ?? '').toString().trim(),
      feeYer: _shippingFee(
        raw['fee_yer'] ?? raw['shipping_yer'] ?? raw['price'],
      ),
      isActive:
          raw['is_active'] != false &&
          raw['is_active'] != 'false' &&
          raw['is_active'] != 0,
      areas: areas,
    );
  }
}
