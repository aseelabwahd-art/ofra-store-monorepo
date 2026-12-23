class OrderItemInput {
  final String productId;
  final String? variantId;
  final String? variantName;
  final String nameAr;
  final int quantity;
  final double unitPriceYer;

  const OrderItemInput({
    required this.productId,
    this.variantId,
    this.variantName,
    required this.nameAr,
    required this.quantity,
    required this.unitPriceYer,
  });

  Map<String, dynamic> toJson() => {
    'product_id': productId,
    if (variantId?.trim().isNotEmpty == true) 'variant_id': variantId!.trim(),
    if (variantName != null) 'variant_name': variantName,
    'quantity': quantity,
    'name_ar': nameAr,
    'unit_price_yer': unitPriceYer,
    'total_price_yer': unitPriceYer * quantity,
  };
}

class CreateOrderRequest {
  final String? accountTicket;
  final String? customerEmail;
  final String customerName;
  final String phone;
  final String governorate;
  final String? shippingZoneId;
  final String? shippingZoneName;
  final String? customAreaName;
  final String addressDetails;
  final String currency;
  final String paymentMethod; // 'cod' | 'transfer_wallet'
  final String? receiptUrl;
  final double shippingYer;
  double get subtotalYer => items.fold<double>(
    0,
    (sum, item) => sum + item.quantity * item.unitPriceYer,
  );
  final List<OrderItemInput> items;

  const CreateOrderRequest({
    this.accountTicket,
    this.customerEmail,
    required this.customerName,
    required this.phone,
    required this.governorate,
    this.shippingZoneId,
    this.shippingZoneName,
    this.customAreaName,
    required this.addressDetails,
    required this.currency,
    required this.paymentMethod,
    this.receiptUrl,
    required this.shippingYer,
    required this.items,
  });

  Map<String, dynamic> toJson() => {
    'customer_name': customerName.trim(),
    if (customerEmail?.trim().isNotEmpty == true) ...{
      'customer_email': customerEmail!.trim(),
      'email': customerEmail!.trim(),
    },
    'phone': phone.trim(),
    'customer_phone': phone.trim(),
    'shipping_address': {
      if (accountTicket != null) 'account_ticket': accountTicket,
      'governorate': governorate.trim(),
      if (shippingZoneId?.trim().isNotEmpty == true)
        'shipping_zone_id': shippingZoneId!.trim(),
      if (shippingZoneName?.trim().isNotEmpty == true)
        'shipping_zone_name': shippingZoneName!.trim(),
      if (customAreaName?.trim().isNotEmpty == true)
        'custom_area_name': customAreaName!.trim(),
      'full_address': addressDetails.trim(),
    },
    'currency_code': currency,
    'subtotal_yer': subtotalYer,
    'shipping_yer': shippingYer,
    'total_yer': subtotalYer + shippingYer,
    'governorate': governorate.trim(),
    'address_details': addressDetails.trim(),
    'currency': currency,
    'payment_method': paymentMethod,
    if (paymentMethod != 'cod' &&
        receiptUrl != null &&
        receiptUrl!.trim().isNotEmpty) ...{
      'receipt_url': receiptUrl!.trim(),
      'payment_receipt_url': receiptUrl!.trim(),
    },
    'items': items.map((e) => e.toJson()).toList(),
  };
}

class OrderResponseModel {
  final String orderNumber;
  final String status;
  final String currency;
  final double subtotalYer;
  final double shippingYer;
  final double totalYer;
  final double displaySubtotal;
  final double displayShipping;
  final double displayTotal;
  final bool persisted;

  const OrderResponseModel({
    required this.orderNumber,
    required this.status,
    required this.currency,
    required this.subtotalYer,
    required this.shippingYer,
    required this.totalYer,
    required this.displaySubtotal,
    required this.displayShipping,
    required this.displayTotal,
    required this.persisted,
  });

  static double _d(dynamic v) {
    if (v == null) return 0.0;
    if (v is num) return v.toDouble();
    final cleaned = v.toString().replaceAll(',', '').trim();
    return double.tryParse(cleaned) ?? 0.0;
  }

  factory OrderResponseModel.fromApiResponse(Map<String, dynamic> json) {
    final order = (json['order'] is Map<String, dynamic>)
        ? json['order'] as Map<String, dynamic>
        : json;

    final currencyCode = (order['currency_code'] ?? order['currency'] ?? 'YER')
        .toString();

    final statusVal =
        (order['order_status'] ?? order['status'] ?? 'pending_review')
            .toString();

    final subtotalVal = _d(
      order['subtotal'] ??
          order['subtotal_amount'] ??
          order['display_subtotal'] ??
          order['subtotal_yer'],
    );
    final shippingVal = _d(
      order['shipping_cost'] ??
          order['shipping_amount'] ??
          order['display_shipping'] ??
          order['shipping_yer'],
    );
    final totalVal = _d(
      order['total_amount'] ?? order['display_total'] ?? order['total_yer'],
    );

    final isYer = currencyCode.toUpperCase() == 'YER';

    return OrderResponseModel(
      orderNumber: (order['order_number'] ?? '').toString(),
      status: statusVal,
      currency: currencyCode,
      subtotalYer: isYer ? subtotalVal : _d(order['subtotal_yer']),
      shippingYer: isYer ? shippingVal : _d(order['shipping_yer']),
      totalYer: isYer ? totalVal : _d(order['total_yer']),
      displaySubtotal: subtotalVal,
      displayShipping: shippingVal,
      displayTotal: totalVal,
      persisted: json['persisted'] != false,
    );
  }
}
