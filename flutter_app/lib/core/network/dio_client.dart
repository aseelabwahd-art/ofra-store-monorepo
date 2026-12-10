import 'package:dio/dio.dart';
import '../constants/api_constants.dart';

class DioClient {
  DioClient._();

  static Dio create() {
    final dio = Dio(
      BaseOptions(
        baseUrl: ApiConstants.baseUrl,
        connectTimeout: const Duration(seconds: 20),
        receiveTimeout: const Duration(seconds: 25),
        sendTimeout: const Duration(seconds: 25),
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
        },
      ),
    );

    dio.interceptors.add(
      InterceptorsWrapper(
        onError: (DioException error, ErrorInterceptorHandler handler) {
          final data = error.response?.data;
          String message = 'تعذر الاتصال بالخادم، يرجى التحقق من الإنترنت والمحاولة مرة أخرى.';

          if (data is Map && data['error'] is String) {
            message = data['error'] as String;
          } else if (error.type == DioExceptionType.connectionTimeout ||
              error.type == DioExceptionType.receiveTimeout) {
            message = 'انتهت مهلة الاتصال بالخادم، يرجى المحاولة مرة أخرى.';
          }

          handler.next(
            error.copyWith(message: message),
          );
        },
      ),
    );

    return dio;
  }
}