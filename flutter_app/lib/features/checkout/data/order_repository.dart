import 'dart:async';

import 'package:dio/dio.dart';

import '../../../core/constants/api_constants.dart';
import 'order_model.dart';
import 'shipping_config.dart';

class OrderRepository {
  final Dio _dio;
  final Duration requestTimeout;

  OrderRepository(
    this._dio, {
    this.requestTimeout = const Duration(seconds: 35),
  });

  Future<List<ShippingGovernorate>> loadShippingSettings() async {
    final response = await _dio.get(ApiConstants.settingsEndpoint);
    final raw = response.data;
    if (raw is! Map) throw const FormatException('Invalid shipping settings');
    final root = raw['data'] is Map ? raw['data'] as Map : raw;
    final settings = root['settings'] is Map
        ? root['settings'] as Map
        : const {};
    final options = root['governorates'] ?? settings['shipping_zones'];
    if (options is! List) {
      throw const FormatException('Shipping governorates are missing');
    }
    final rows = options
        .whereType<Map>()
        .map(ShippingGovernorate.fromJson)
        .where((row) => row.name.isNotEmpty)
        .toList();
    if (rows.isEmpty) {
      throw const FormatException('Shipping governorates are empty');
    }
    return rows;
  }

  Future<OrderResponseModel> createOrder(
    CreateOrderRequest request, {
    String? accessToken,
  }) async {
    if ((accessToken != null) != (request.accountTicket != null)) {
      throw const OrderFailure('تعذّر ربط الطلب بالحساب.');
    }
    if (request.paymentMethod != 'cod' &&
        (request.receiptUrl ?? '').trim().isEmpty) {
      throw const OrderFailure('يرجى رفع إيصال الدفع أولاً.');
    }
    final response = await _dio
        .post(
          ApiConstants.ordersEndpoint,
          data: request.toJson(),
          options: Options(
            followRedirects: false,
            connectTimeout: const Duration(seconds: 15),
            sendTimeout: const Duration(seconds: 20),
            receiveTimeout: const Duration(seconds: 25),
            headers: {
              if (accessToken != null) 'Authorization': 'Bearer $accessToken',
            },
          ),
        )
        .timeout(requestTimeout);

    final rawData = response.data;
    if (rawData is! Map<String, dynamic>) {
      throw Exception('استجابة غير متوقعة من الخادم.');
    }

    if (rawData['ok'] != true || rawData['persisted'] != true) {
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

String orderError(
  dynamic data,
  int? status, {
  bool noResponse = false,
  bool timeout = false,
}) {
  if (timeout) {
    return 'انتهت مهلة إرسال الطلب. قد يكون الطلب وصل دون تأكيد؛ تحقق من حالة الطلب قبل إعادة المحاولة.';
  }
  final preflight = data is Map ? data['error']?.toString() ?? '' : '';
  if (preflight.toLowerCase().contains('missing supabase_url') ||
      preflight.toLowerCase().contains('missing supabase_anon_key')) {
    return 'خدمة المتجر غير مهيأة: تحقق الإدارة من إعداد SUPABASE_URL وSUPABASE_ANON_KEY في Worker.';
  }
  if (preflight.toLowerCase().contains('missing supabase_service_role_key')) {
    return 'خدمة إرسال الطلبات غير مهيأة. أبلغ إدارة المتجر للتحقق من إعداد Worker.';
  }
  if (noResponse) {
    return 'تعذّر الاتصال بخدمة الطلبات. قد يكون الطلب وصل دون تأكيد؛ تحقق من حالة الطلب قبل إعادة المحاولة.';
  }
  final code = data is Map ? data['error']?.toString() ?? '' : '';
  final serverMessage = data is Map
      ? data['message']?.toString().trim() ?? ''
      : data?.toString().trim() ?? '';
  final rawMessage = serverMessage.isNotEmpty
      ? serverMessage
      : data is Map
      ? data['error']?.toString().trim() ?? ''
      : data?.toString().trim() ?? '';
  final message = '$code $rawMessage'.toLowerCase();
  if (status == 401 || message.contains('ticket')) {
    return 'تعذّر تأكيد الحساب. سجّل الدخول مجددًا.';
  }
  if (code.toLowerCase() == 'receipt_used') {
    return serverMessage.isNotEmpty
        ? serverMessage
        : 'هذا الإيصال مستخدم بالفعل ولا يمكن استخدامه لطلب آخر.';
  }
  if (message.contains('cod_unavailable')) {
    return 'الدفع عند الاستلام متاح فقط في صنعاء وأمانة العاصمة. اختر التحويل أو المحفظة.';
  }
  if (message.contains('shipping_zone_required')) {
    return 'اختر منطقة مفعّلة تابعة للمحافظة لإتمام الطلب.';
  }
  if (message.contains('invalid_shipping_zone')) {
    return 'المنطقة المختارة غير صالحة أو لم تعد متاحة. اختر منطقة أخرى.';
  }
  if (message.contains('invalid_shipping_area')) {
    return 'اسم المنطقة اليدوي غير صالح. أدخل اسماً لا يتجاوز 120 حرفاً.';
  }
  if (message.contains('invalid_governorate')) {
    return 'المحافظة المختارة غير متاحة للشحن. اختر محافظة أخرى.';
  }
  if (message.contains('invalid_order') || message.contains('invalid order')) {
    return 'بيانات الطلب غير مقبولة: الاسم من 1 إلى 150 حرفاً، والهاتف من 7 إلى 15 رقماً، والعنوان الكامل لا يتجاوز 1000 حرف. اختر محافظة صحيحة وعملة YER أو SAR أو USD. الدفع عند الاستلام متاح فقط في صنعاء وأمانة العاصمة.';
  }
  if (message.contains('invalid_quantity')) {
    return 'كمية أحد المنتجات غير صالحة أو تكرر المنتج نفسه في السلة. حدّث السلة وتحقق من الكميات.';
  }
  if (message.contains('invalid_variant')) {
    if (serverMessage.isNotEmpty &&
        serverMessage.toLowerCase() != code.toLowerCase()) {
      return serverMessage;
    }
    return 'تغيّر أحد خيارات منتج في السلة. أزل هذا العنصر وحده، ثم أعد اختيار الخيار المتاح من صفحة المنتج وأضفه مجدداً؛ اترك بقية السلة كما هي.';
  }
  if (message.contains('invalid_product')) {
    return 'أحد المنتجات لم يعد متاحاً. حدّث المتجر وأزل المنتج غير المتاح من السلة.';
  }
  if (message.contains('invalid_coupon')) {
    return 'كود الخصم غير صالح أو انتهت صلاحيته أو لم يعد مستوفياً لشروط الطلب.';
  }
  if (message.contains('price_changed')) {
    return 'تغيّر سعر أحد المنتجات. حدّث المتجر وراجع الأسعار في السلة.';
  }
  if (message.contains('total_changed')) {
    return 'تغيّر إجمالي الطلب أو رسوم الشحن. حدّث المتجر وراجع المبلغ قبل إعادة المحاولة.';
  }
  if (message.contains('price') || message.contains('total')) {
    return 'تغيّر السعر أو الشحن. حدّث المتجر وراجع السلة.';
  }
  if (message.contains('receipt')) {
    return 'لم يُقبل الإيصال أو استُخدم من قبل. ارفع صورة جديدة وواضحة بإحدى الصيغ المدعومة ثم أعد المحاولة.';
  }
  if (message.contains('stock')) {
    return 'الكمية المطلوبة غير متوفرة. راجع السلة.';
  }
  if (message.contains('phone')) return 'تحقق من رقم هاتف المستلم.';
  if (status == 429) return 'طلبات كثيرة، انتظر قليلاً قبل المحاولة مجدداً.';
  if (status == 500) {
    return 'واجهت خدمة الطلبات خطأ داخلياً (500). تحقق من إعدادات Worker ثم راجع حالة الطلب قبل إعادة المحاولة.';
  }
  if (status == 502 || status == 503 || status == 504) {
    return 'تعذر الوصول إلى خدمة الطلبات أو انتهت مهلة الخادم ($status). تحقق من حالة الطلب قبل إعادة المحاولة.';
  }
  if (status == 400 || status == 422) {
    if (serverMessage.isNotEmpty &&
        serverMessage.toLowerCase() != code.toLowerCase()) {
      return 'رفض الخادم الطلب: $serverMessage';
    }
    if (rawMessage.isNotEmpty &&
        !const {
          'invalid_order',
          'bad_request',
          'request_failed',
        }.contains(rawMessage.toLowerCase())) {
      return 'رفض الخادم الطلب: $rawMessage';
    }
    return 'رفض الخادم الطلب لوجود حقل غير مقبول ولم يحدد اسمه. تحقق من الاسم والهاتف والعنوان والمحافظة والدفع والعملة، ثم حدّث السلة وأعد المحاولة.';
  }
  return 'تعذر تأكيد الطلب، تحقق من حالة الطلب قبل إعادة المحاولة.';
}
