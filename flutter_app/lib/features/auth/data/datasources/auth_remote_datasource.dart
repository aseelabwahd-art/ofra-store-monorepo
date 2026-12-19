import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:supabase_flutter/supabase_flutter.dart' hide AuthUser;

import '../../domain/models/auth_user.dart';

import 'package:dio/dio.dart';

import '../../../storefront/data/store_read.dart';

class OtpFailure implements Exception {
  final String message;
  final int retryAfter;
  const OtpFailure(this.message, {this.retryAfter = 0});
}

class AuthRemoteDataSource {
  final Dio _dio;
  final GoTrueClient? client;
  Uri? callback;
  String? _recoveryToken;
  AuthRemoteDataSource(this._dio, {this.client, this.callback});

  GoTrueClient get _auth =>
      client ?? (throw const OtpFailure('خدمة تسجيل الدخول غير متاحة حالياً.'));

  AuthUser _user(User user) => AuthUser(
    id: user.id,
    email: user.email,
    phone: user.phone,
    channel: user.appMetadata['provider']?.toString(),
    verifiedAt: DateTime.now(),
  );

  Stream<AuthUser?> get sessionChanges =>
      client?.onAuthStateChange
          .where(
            (event) =>
                event.event == AuthChangeEvent.signedIn ||
                event.event == AuthChangeEvent.signedOut,
          )
          .map(
            (event) =>
                event.session == null ? null : _user(event.session!.user),
          ) ??
      const Stream.empty();

  Future<AuthUser?> restore() async {
    final uri = callback;
    callback = null;
    if (uri != null) {
      final code = uri.queryParameters['code'];
      if (code == null ||
          code.isEmpty ||
          uri.queryParameters.containsKey('error')) {
        throw const OtpFailure('أُلغي تسجيل الدخول عبر جوجل أو تعذّر إكماله.');
      }
      await _auth.exchangeCodeForSession(code);
    }
    final session = await client?.getSession();
    return session == null ? null : _user(session.user);
  }

  Future<AuthUser> signInWithPassword(String email, String password) async {
    final result = await _auth.signInWithPassword(
      email: email,
      password: password,
    );
    final session = result.session;
    if (session == null) throw const OtpFailure('تعذّر تأكيد تسجيل الدخول.');
    return _user(session.user);
  }

  static Uri googleRedirect(Uri page) => Uri(
    scheme: page.scheme,
    host: page.host,
    port: page.hasPort ? page.port : null,
    path: page.path,
    queryParameters: {'ofra_auth': 'google'},
  );

  Future<void> signInWithGoogle() async {
    // Avoid leaving the storefront for an unconfigured provider's error page.
    final settings = await _dio.get(
      '$storeReadUrl/auth/v1/settings',
      options: Options(headers: {'apikey': storeReadKey}),
    );
    if (settings.data['external']?['google'] != true) {
      throw const OtpFailure(
        'تسجيل الدخول عبر جوجل غير مفعّل حالياً. استخدم البريد الإلكتروني.',
      );
    }
    final launched = await _auth.signInWithOAuth(
      OAuthProvider.google,
      redirectTo: kIsWeb
          ? googleRedirect(Uri.base).toString()
          : 'ofrastore://account',
    );
    if (!launched) {
      throw const OtpFailure('تعذّر فتح صفحة تسجيل الدخول عبر جوجل.');
    }
  }

  Future<void> sendRecoveryCode(String email) async {
    cancelRecovery();
    await _auth.resetPasswordForEmail(email);
  }

  // Recovery is deliberately isolated from the SDK's persisted login session.
  Future<void> verifyRecoveryCode(String email, String code) async {
    final result = await _dio.post(
      '$storeReadUrl/auth/v1/verify',
      options: Options(headers: {'apikey': storeReadKey}),
      data: {'type': 'recovery', 'email': email, 'token': code},
    );
    final data = result.data;
    final token = data is Map ? data['access_token'] : null;
    if (token is! String ||
        token.isEmpty ||
        data['user']?['email']?.toString().toLowerCase() !=
            email.toLowerCase()) {
      throw const OtpFailure('رمز التحقق غير صحيح أو منتهي الصلاحية.');
    }
    _recoveryToken = token;
  }

  Future<void> updatePassword(String password) async {
    final token = _recoveryToken;
    if (token == null) {
      throw const OtpFailure('انتهت صلاحية التحقق. اطلب رمزاً جديداً.');
    }
    await _dio.put(
      '$storeReadUrl/auth/v1/user',
      options: Options(
        headers: {'apikey': storeReadKey, 'Authorization': 'Bearer $token'},
      ),
      data: {'password': password},
    );
    cancelRecovery();
  }

  void cancelRecovery() => _recoveryToken = null;

  String _phone(String input) {
    var number = input.trim().replaceAll(RegExp(r'[\s()-]'), '');
    if (number.startsWith('00')) number = '+${number.substring(2)}';
    if (RegExp(r'^0?7[0-9]{8}$').hasMatch(number)) {
      number = '967${number.substring(number.length - 9)}';
    }
    if (!number.startsWith('+')) number = '+$number';
    if (!RegExp(r'^\+[1-9][0-9]{7,14}$').hasMatch(number)) {
      throw const OtpFailure('يرجى إدخال رقم هاتف صحيح مع مفتاح الدولة.');
    }
    return number;
  }

  Future<Map> _post(String route, Map<String, dynamic> data) async {
    try {
      final response = await _dio.post(
        '$storeReadUrl/auth/v1/$route',
        options: Options(headers: {'apikey': storeReadKey}),
        data: data,
      );
      if (response.data is! Map || response.data['error'] != null) {
        throw const OtpFailure('تعذّر إكمال التحقق، يرجى المحاولة لاحقاً.');
      }
      return response.data as Map;
    } on DioException catch (e) {
      final status = e.response?.statusCode;
      final body = e.response?.data;
      final code = body is Map ? body['error_code'] : null;
      if (status == 429 || code == 'over_sms_send_rate_limit') {
        final seconds =
            int.tryParse(e.response?.headers.value('retry-after') ?? '') ?? 60;
        throw OtpFailure(
          'تجاوزت عدد المحاولات. انتظر قبل طلب رمز جديد.',
          retryAfter: seconds.clamp(1, 3600),
        );
      }
      if (status == null || status == 408 || status == 504) {
        throw const OtpFailure(
          'تعذّر الاتصال بخدمة التحقق في الوقت المحدد. تحقق من الإنترنت وحاول مجدداً.',
        );
      }
      if (status == 404 ||
          code == 'phone_provider_disabled' ||
          code == 'sms_send_failed' ||
          status >= 500) {
        throw const OtpFailure(
          'خدمة التحقق عبر الهاتف غير متاحة حالياً. حاول لاحقاً أو تابع كزائر.',
        );
      }
      throw OtpFailure(
        route == 'verify'
            ? 'رمز التحقق غير صحيح أو منتهي الصلاحية.'
            : 'تعذّر إرسال الرمز. تحقق من الرقم وتوفر قناة الإرسال.',
      );
    }
  }

  Future<void> requestOtp({
    required String phone,
    required String channel,
  }) async {
    await _post('otp', {
      'phone': _phone(phone),
      'channel': channel,
      'create_user': true,
    });
  }

  Future<Map<String, dynamic>> confirmOtp({
    required String phone,
    required String code,
    required String channel,
  }) async {
    final number = _phone(phone);
    final data = await _post('verify', {
      'phone': number,
      'token': code.trim(),
      'type': 'sms',
    });
    final user = data['user'];
    final token = data['access_token'];
    if (token is! String ||
        token.isEmpty ||
        user is! Map ||
        user['id'] == null ||
        _phone(user['phone']?.toString() ?? '') != number) {
      throw const OtpFailure('لم يتم تأكيد رقم الهاتف. اطلب رمزاً جديداً.');
    }
    if (client != null && data['refresh_token'] != null) {
      await _auth.recoverSession(jsonEncode(data));
    }
    return {'token': token, 'user_id': user['id'], 'phone': number};
  }
}

OtpFailure authFailure(Object error) {
  if (error is OtpFailure) return error;
  final dio = error is DioException ? error : null;
  final sdk = error is AuthException ? error : null;
  final body = dio?.response?.data;
  final code = sdk?.code ?? (body is Map ? body['error_code'] : null);
  final status =
      dio?.response?.statusCode ?? int.tryParse(sdk?.statusCode ?? '');
  if (status == 429 || code?.toString().startsWith('over_') == true) {
    return const OtpFailure(
      'محاولات كثيرة. انتظر دقيقة قبل المحاولة مجدداً.',
      retryAfter: 60,
    );
  }
  if (error is TimeoutException ||
      error is AuthRetryableFetchException ||
      (dio != null && status == null) ||
      status == 408 ||
      status == 504) {
    return const OtpFailure(
      'تعذّر الاتصال بالخادم. تحقق من الإنترنت وحاول مجدداً.',
    );
  }
  return OtpFailure(switch (code) {
    'invalid_credentials' => 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
    'email_not_confirmed' => 'يرجى تأكيد بريدك الإلكتروني أولاً.',
    'email_provider_disabled' ||
    'provider_disabled' ||
    'oauth_provider_not_supported' =>
      'طريقة تسجيل الدخول هذه غير مفعّلة حالياً.',
    'otp_expired' ||
    'otp_disabled' => 'الرمز غير صحيح أو انتهت صلاحيته. اطلب رمزاً جديداً.',
    'same_password' => 'اختر كلمة مرور مختلفة عن السابقة.',
    'weak_password' => 'اختر كلمة مرور أقوى.',
    _ => 'تعذّر إكمال العملية. تحقق من البيانات وحاول مجدداً.',
  });
}
