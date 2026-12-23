import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:supabase_flutter/supabase_flutter.dart' hide AuthUser;

import '../../domain/models/auth_user.dart';

import 'package:dio/dio.dart';

import '../../../storefront/data/store_read.dart';

class AccountNotFound implements Exception {}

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
    name: (user.userMetadata?['full_name'] ?? user.userMetadata?['name'])
        ?.toString(),
    contactPhone: user.userMetadata?['phone']?.toString(),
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
      final flow = uri.queryParameters['ofra_auth'];
      final code = uri.queryParameters['code'];
      if (code == null ||
          code.isEmpty ||
          uri.queryParameters.containsKey('error')) {
        throw OtpFailure(
          flow == 'signup'
              ? 'تعذّر تأكيد البريد الإلكتروني. اطلب رابط تأكيد جديداً.'
              : flow == 'recovery'
              ? 'انتهت صلاحية رابط استعادة كلمة المرور. اطلب رابطاً جديداً.'
              : 'أُلغي تسجيل الدخول أو تعذّر إكماله.',
        );
      }
      final result = await _auth.exchangeCodeForSession(code);
      if (flow == 'recovery') {
        final session = result.session;
        if (session.accessToken.isEmpty) {
          throw const OtpFailure(
            'تعذّر التحقق من رابط استعادة كلمة المرور. اطلب رابطاً جديداً.',
          );
        }
        _recoveryToken = session.accessToken;
        final user = _user(session.user);
        await _auth.signOut(scope: SignOutScope.local);
        return user;
      }
    }
    final session = await client?.getSession();
    return session == null ? null : _user(session.user);
  }

  Future<AuthUser?> signUp({
    required String name,
    required String phone,
    required String email,
    required String password,
  }) async {
    final result = await _auth.signUp(
      email: email,
      password: password,
      data: {'full_name': name, if (phone.isNotEmpty) 'phone': phone},
      emailRedirectTo: kIsWeb ? signupRedirect(Uri.base).toString() : null,
    );
    final session = result.session;
    return session == null ? null : _user(session.user);
  }

  Future<AuthUser> signInWithPassword(String email, String password) async {
    final AuthResponse result;
    try {
      result = await _auth.signInWithPassword(email: email, password: password);
    } on AuthException catch (error) {
      if (error.code == 'user_not_found') throw AccountNotFound();
      rethrow;
    }
    final session = result.session;
    if (session == null) throw const OtpFailure('تعذّر تأكيد تسجيل الدخول.');
    return _user(session.user);
  }

  static Uri signupRedirect(Uri page) => _redirect(page, 'signup');
  static Uri recoveryRedirect(Uri page) => _redirect(page, 'recovery');
  static Uri googleRedirect(Uri page) => _redirect(page, 'google');

  static Uri _redirect(Uri page, String flow) => Uri(
    scheme: page.scheme,
    host: page.host,
    port: page.hasPort ? page.port : null,
    path: page.path,
    queryParameters: {'ofra_auth': flow},
  );

  Future<void> signInWithGoogle() => _oauth(OAuthProvider.google, 'جوجل');
  Future<void> signInWithApple() => _oauth(OAuthProvider.apple, 'Apple');

  Future<void> _oauth(OAuthProvider provider, String label) async {
    // Avoid leaving the storefront for an unconfigured provider's error page.
    final settings = await _dio.get(
      '$storeReadUrl/auth/v1/settings',
      options: Options(headers: {'apikey': storeReadKey}),
    );
    if (settings.data['external']?[provider.name] != true) {
      throw OtpFailure(
        'تسجيل الدخول عبر $label غير مفعّل حالياً. استخدم البريد الإلكتروني.',
      );
    }
    final launched = await _auth.signInWithOAuth(
      provider,
      redirectTo: kIsWeb
          ? _redirect(Uri.base, provider.name).toString()
          : 'ofrastore://account',
    );
    if (!launched) {
      throw OtpFailure('تعذّر فتح صفحة تسجيل الدخول عبر $label.');
    }
  }

  Future<void> sendRecoveryCode(String email) async {
    cancelRecovery();
    await _auth.resetPasswordForEmail(
      email,
      redirectTo: kIsWeb ? recoveryRedirect(Uri.base).toString() : null,
    );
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

  static String normalizePhone(String input) {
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
      'phone': normalizePhone(phone),
      'channel': channel,
      'create_user': true,
    });
  }

  Future<Map<String, dynamic>> confirmOtp({
    required String phone,
    required String code,
    required String channel,
  }) async {
    final number = normalizePhone(phone);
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
        normalizePhone(user['phone']?.toString() ?? '') != number) {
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
  final rawCode =
      sdk?.code ?? (body is Map ? body['error_code'] ?? body['code'] : null);
  // Some web responses omit the version header used by GoTrue to read the code.
  final message = sdk?.message.trim().toLowerCase() ?? '';
  final code = rawCode is String && rawCode.isNotEmpty
      ? rawCode
      : switch (message) {
          'invalid login credentials' => 'invalid_credentials',
          'user already registered' => 'user_already_exists',
          'email not confirmed' => 'email_not_confirmed',
          'signups not allowed for this instance' => 'signup_disabled',
          _ when message.startsWith('email address not authorized') =>
            'email_address_not_authorized',
          _
              when message.startsWith('email address') &&
                  message.endsWith('is invalid') =>
            'email_address_invalid',
          _ => null,
        };
  final status =
      dio?.response?.statusCode ?? int.tryParse(sdk?.statusCode ?? '');
  if (status == 429 || code?.startsWith('over_') == true) {
    return const OtpFailure(
      'محاولات كثيرة. انتظر دقيقة قبل المحاولة مجدداً.',
      retryAfter: 60,
    );
  }
  if (status != null && status >= 500 && status != 504) {
    return const OtpFailure(
      'تعذّر إكمال الطلب لدى خدمة الحسابات. حاول لاحقاً.',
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
    'email_address_not_authorized' => 'خدمة البريد في المتجر لا تسمح بإرسال رابط التأكيد إلى هذا العنوان. تواصل مع إدارة المتجر.',
    'email_address_invalid' => 'لم تقبل خدمة التسجيل عنوان البريد الإلكتروني. راجع العنوان أو استخدم بريداً آخر.',
    'captcha_failed' =>
      'تعذّر التحقق من الطلب. تواصل مع إدارة المتجر لتفعيل اختبار التحقق.',
    'validation_failed' =>
      'رفضت خدمة الحسابات بيانات الطلب. راجع البريد وكلمة المرور.',
    'bad_json' => 'تعذّر قراءة طلب الحساب. حدّث الصفحة وحاول مجدداً.',
    'user_already_exists' ||
    'email_exists' => 'جرّب تسجيل الدخول أو استعادة كلمة المرور لهذا البريد.',
    'signup_disabled' => 'إنشاء الحسابات غير متاح حالياً.',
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
    _ when code != null && RegExp(r'^[a-z][a-z0-9_]{2,55}$').hasMatch(code) =>
      'تعذّر إكمال الطلب. أرسل رمز الخطأ لإدارة المتجر ($code).',
    _ when status == 400 =>
      'رفضت خدمة الحسابات الطلب (400). تواصل مع إدارة المتجر.',
    _ => 'تعذّر إكمال العملية. تحقق من البيانات وحاول مجدداً.',
  });
}
