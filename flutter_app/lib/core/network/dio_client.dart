import 'package:dio/dio.dart';
import 'package:http/http.dart' as http;

import '../constants/api_constants.dart';

class DioClient {
  DioClient._();

  static final _hosts = <String, _Circuit>{};

  static Future<http.Response> send(
    Uri uri, {
    required Map<String, String> headers,
    Object? body,
  }) async {
    final host = _hosts.putIfAbsent(uri.origin, _Circuit.new);
    if (!host.allow()) throw StateError(host.blocked);
    try {
      final response =
          await (body == null
                  ? http.get(uri, headers: headers)
                  : http.post(uri, headers: headers, body: body))
              .timeout(const Duration(seconds: 45));
      if (response.statusCode >= 500 || response.statusCode == 429) {
        host.fail('HTTP ${response.statusCode}');
      } else {
        _hosts.remove(uri.origin);
      }
      return response;
    } catch (error) {
      host.fail(error.toString());
      rethrow;
    }
  }

  // A failed optional product lookup must not block unrelated tables or checkout.
  static String _circuitKey(RequestOptions request) =>
      request.extra['storeRead'] == true ||
          request.uri.path == ApiConstants.ordersEndpoint
      ? '${request.uri.origin}${request.uri.path}'
      : request.uri.origin;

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
        onRequest: (options, handler) {
          final host = _hosts.putIfAbsent(_circuitKey(options), _Circuit.new);
          if (!host.allow()) {
            return handler.reject(
              DioException(requestOptions: options, message: host.blocked),
            );
          }
          handler.next(options);
        },
        onResponse: (response, handler) {
          _hosts.remove(_circuitKey(response.requestOptions));
          handler.next(response);
        },
        onError: (DioException error, ErrorInterceptorHandler handler) {
          final origin = _circuitKey(error.requestOptions);
          final host = _hosts.putIfAbsent(origin, _Circuit.new);
          host.probing = false;
          final status = error.response?.statusCode;
          if (status == 429 ||
              (status ?? 0) >= 500 ||
              (status == null && error.type != DioExceptionType.cancel)) {
            host.fail(
              error.error?.toString() ?? error.message ?? error.type.name,
            );
          } else if (status != null) {
            _hosts.remove(origin);
          }
          final data = error.response?.data;
          String message = error.message ?? error.toString();

          if (data is Map && data['error'] is String) {
            message = data['error'] as String;
          } else if (error.type == DioExceptionType.connectionTimeout ||
              error.type == DioExceptionType.receiveTimeout) {
            message = 'انتهت مهلة الاتصال بالخادم، يرجى المحاولة مرة أخرى.';
          }

          handler.next(error.copyWith(message: message));
        },
      ),
    );

    return dio;
  }
}

class _Circuit {
  String get blocked => 'الاتصال متوقف مؤقتاً بعد فشل الطلب: $reason';
  bool allow() {
    if (probing || DateTime.now().isBefore(until)) return false;
    probing = failures > 0;
    return true;
  }

  void fail(String message) {
    probing = false;
    // Concurrent failures from the same batch count as one failed attempt.
    if (DateTime.now().isBefore(until)) return;
    reason = message;
    until = DateTime.now().add(
      Duration(seconds: (3 << failures.clamp(0, 6)).clamp(3, 120)),
    );
    failures++;
  }

  int failures = 0;
  bool probing = false;
  String reason = '';
  DateTime until = DateTime.fromMillisecondsSinceEpoch(0);
}
