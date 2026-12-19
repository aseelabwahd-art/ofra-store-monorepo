import 'package:dio/dio.dart';

import '../../../core/constants/api_constants.dart';
import 'order_model.dart';

class OrderRepository {
  final Dio _dio;

  OrderRepository(this._dio);

  Future<OrderResponseModel> createOrder(CreateOrderRequest request) async {
    if (request.paymentMethod != 'cod' &&
        (request.receiptUrl ?? '').trim().isEmpty) {
      throw const OrderFailure('يرجى رفع إيصال الدفع أولاً.');
    }
    final response = await _dio.post(
      ApiConstants.ordersEndpoint,
      data: request.toJson(),
    );

    final rawData = response.data;
    if (rawData is! Map<String, dynamic>) {
      throw Exception('استجابة غير متوقعة من الخادم.');
    }

    if (rawData['ok'] != true || rawData['persisted'] == false) {
      throw OrderFailure(orderError(rawData, response.statusCode));
    }
    final order = OrderResponseModel.fromApiResponse(rawData);
    if (order.orderNumber.isEmpty) {
      throw const OrderFailure(
        'لم يصل رقم الطلب، تواصل مع المتجر قبل إعادة الإرسال.',
      );
    }
    return order;
  }
}

class OrderFailure implements Exception {
  final String message;
  const OrderFailure(this.message);
}

String orderError(dynamic data, int? status) {
  final message = (data is Map ? data['error'] ?? data['message'] : data)
      .toString()
      .toLowerCase();
  if (message.contains('receipt')) {
    return 'لم يقبل الخادم إيصال الدفع. اختر صورة واضحة وأعد المحاولة.';
  }
  if (message.contains('stock')) {
    return 'الكمية المطلوبة غير متوفرة. راجع السلة.';
  }
  if (message.contains('phone')) return 'تحقق من رقم هاتف المستلم.';
  if (status == 429) return 'طلبات كثيرة، انتظر قليلاً قبل المحاولة مجدداً.';
  if (status == 400 || status == 422) {
    return 'راجع بيانات المستلم والعنوان وطريقة الدفع والمنتجات.';
  }
  return 'تعذر تأكيد الطلب، تحقق من حالة الطلب قبل إعادة المحاولة.';
}
