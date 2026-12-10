class OrderItemInput {
  final String productId;
  final String nameAr;
  final int quantity;
  final double unitPriceYer;

  const OrderItemInput({
    required this.productId,
    required this.nameAr,
    required this.quantity,
    required this.unitPriceYer,
  });

  Map<String, dynamic> toJson() => {
    'product_id': productId,
    'quantity': quantity,
  };
}

class CreateOrderRequest {
  final String customerName;
  final String phone;
  final String governorate;
  final String addressDetails;
  final String currency;
  final String paymentMethod; // 'cod' | 'transfer_wallet'
  final String? receiptUrl;
  final List<OrderItemInput> items;

  const CreateOrderRequest({
    required this.customerName,
    required this.phone,
    required this.governorate,
    required this.addressDetails,
    required this.currency,
    required this.paymentMethod,
    this.receiptUrl,
    required this.items,
  });

  Map<String, dynamic> toJson() => {
    'customer_name': customerName.trim(),
    'phone': phone.trim(),
    'governorate': governorate.trim(),
    'address_details': addressDetails.trim(),
    'currency': currency,
    'payment_method': paymentMethod,
    if (receiptUrl != null && receiptUrl!.trim().isNotEmpty)
      'receipt_url': receiptUrl!.trim(),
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
      order['subtotal'] ?? order['display_subtotal'] ?? order['subtotal_yer'],
    );
    final shippingVal = _d(
      order['shipping_cost'] ??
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
