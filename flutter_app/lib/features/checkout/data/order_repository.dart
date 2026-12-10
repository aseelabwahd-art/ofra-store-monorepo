import 'package:dio/dio.dart';

import '../../../core/constants/api_constants.dart';
import 'order_model.dart';

class OrderRepository {
  final Dio _dio;

  OrderRepository(this._dio);

  Future<OrderResponseModel> createOrder(CreateOrderRequest request) async {
    final response = await _dio.post(
      ApiConstants.ordersEndpoint,
      data: request.toJson(),
    );

    final rawData = response.data;
    if (rawData is! Map<String, dynamic>) {
      throw Exception('استجابة غير متوقعة من الخادم.');
    }

    if (rawData['ok'] != true) {
      throw Exception(
        rawData['error'] ?? 'تعذر إرسال الطلب، يرجى التحقق من البيانات.',
      );
    }

    return OrderResponseModel.fromApiResponse(rawData);
  }
}
