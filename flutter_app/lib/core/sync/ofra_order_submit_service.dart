import 'dart:convert';
import 'dart:typed_data';
import 'dart:math';

import '../network/dio_client.dart';

typedef JsonMap = Map<String, dynamic>;
typedef JsonList = List<JsonMap>;

class OfraOrderSubmitService {
  final String supabaseUrl;
  final String anonKey;
  final String bucket;

  OfraOrderSubmitService({
    required this.supabaseUrl,
    required this.anonKey,
    this.bucket = 'store-media',
  });

  String get _baseUrl => supabaseUrl.replaceAll(RegExp(r'/+$'), '');

  Map<String, String> _headers([Map<String, String>? extra]) => {
    'apikey': anonKey,
    'Authorization': 'Bearer $anonKey',
    'Accept': 'application/json',
    ...?extra,
  };

  Future<String?> uploadReceiptBytes({
    required Uint8List bytes,
    required String fileExtension,
    String mimeType = 'image/jpeg',
  }) async {
    final cleanExt = fileExtension.replaceAll('.', '').toLowerCase();
    final random = Random.secure();
    final id = base64UrlEncode(List.generate(18, (_) => random.nextInt(256)));
    final path = 'receipts/$id.$cleanExt';
    final uri = Uri.parse('$_baseUrl/storage/v1/object/$bucket/$path');

    final res = await DioClient.send(
      uri,
      headers: {
        'apikey': anonKey,
        if (!anonKey.startsWith('sb_publishable_'))
          'Authorization': 'Bearer $anonKey',
        'Content-Type': mimeType,
      },
      body: bytes,
    );

    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw Exception('تعذّر رفع الإيصال. تحقق من الصورة وحاول مرة أخرى.');
    }

    return '$_baseUrl/storage/v1/object/public/$bucket/$path';
  }

  Future<JsonMap> createOrder({
    required String customerName,
    required String customerPhone,
    String? customerEmail,
    required JsonMap shippingAddress,
    required String paymentMethod,
    String? paymentReceiptUrl,
    required double subtotalAmount,
    double discountAmount = 0,
    double shippingAmount = 0,
    required double totalAmount,
    String currencyCode = 'YER',
    String? couponCode,
    required JsonList items,
    String? customerNote,
  }) async {
    final orderNumber =
        'OFRA-${DateTime.now().year}-${DateTime.now().millisecondsSinceEpoch % 900000 + 100000}';
    final payload = <String, dynamic>{
      'order_number': orderNumber,
      'customer_name': customerName.trim(),
      'customer_phone': customerPhone.trim(),
      'customer_email': (customerEmail?.trim().isEmpty ?? true)
          ? null
          : customerEmail!.trim(),
      'shipping_address': shippingAddress,
      'payment_method': paymentMethod,
      'payment_receipt_url': paymentReceiptUrl,
      'subtotal_amount': subtotalAmount,
      'discount_amount': discountAmount,
      'shipping_amount': shippingAmount,
      'total_amount': totalAmount,
      'currency_code': currencyCode,
      'coupon_code': couponCode,
      'items': items,
      'customer_note': (customerNote?.trim().isEmpty ?? true)
          ? null
          : customerNote!.trim(),
      'order_status': 'pending_review',
    };

    final res = await DioClient.send(
      Uri.parse('$_baseUrl/rest/v1/orders'),
      headers: _headers({
        'Content-Type': 'application/json',
        'Prefer': 'return=representation',
      }),
      body: jsonEncode(payload),
    );

    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw Exception('Order creation failed (${res.statusCode}): ${res.body}');
    }

    final decoded = jsonDecode(res.body);
    JsonMap created = payload;
    if (decoded is List && decoded.isNotEmpty) {
      created = Map<String, dynamic>.from(decoded.first as Map);
    } else if (decoded is Map) {
      created = Map<String, dynamic>.from(decoded);
    }

    final orderId = created['id'];
    if (orderId != null && items.isNotEmpty) {
      final orderItemsPayload = items.map((it) {
        final rawQty = (it['quantity'] as num?)?.toInt() ?? 1;
        final qty = rawQty < 1 ? 1 : rawQty;
        final unitPrice = (it['unit_price'] as num?)?.toDouble() ?? 0.0;
        final lineTotal = qty * unitPrice;
        final nameAr = (it['product_name_ar'] ?? it['product_name'] ?? 'منتج')
            .toString()
            .trim();
        final variantName = it['variant_name'];
        return <String, dynamic>{
          'order_id': orderId,
          'product_id': it['product_id'],
          'variant_id': it['variant_id'],
          'product_name_ar': nameAr.isEmpty ? 'منتج' : nameAr,
          'variant_label_ar': variantName,
          'sku': it['sku'],
          'image_url': it['image_url'],
          'quantity': qty,
          'unit_price': unitPrice,
          'line_total': lineTotal,
          'variant_name': variantName,
          'total_price': lineTotal,
        };
      }).toList();

      final itemsRes = await DioClient.send(
        Uri.parse('$_baseUrl/rest/v1/order_items'),
        headers: _headers({
          'Content-Type': 'application/json',
          'Prefer': 'return=minimal',
        }),
        body: jsonEncode(orderItemsPayload),
      );

      if (itemsRes.statusCode < 200 || itemsRes.statusCode >= 300) {
        throw Exception(
          'Order items creation failed (${itemsRes.statusCode}): ${itemsRes.body}',
        );
      }
    }

    return created;
  }
}
