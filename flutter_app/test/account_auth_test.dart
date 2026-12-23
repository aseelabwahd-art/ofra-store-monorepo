import 'dart:async';
import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:supabase_flutter/supabase_flutter.dart' as sb;
import 'package:ofra_store_app/features/auth/data/datasources/auth_remote_datasource.dart';
import 'package:ofra_store_app/features/auth/domain/models/auth_user.dart';
import 'package:ofra_store_app/features/auth/domain/repositories/auth_repository.dart';
import 'package:ofra_store_app/features/auth/presentation/screens/phone_otp_screen.dart';
import 'package:ofra_store_app/features/auth/presentation/viewmodels/auth_viewmodel.dart';

class _MemoryStorage extends sb.GotrueAsyncStorage {
  final values = <String, String>{};
  @override
  Future<String?> getItem({required String key}) async => values[key];
  @override
  Future<void> setItem({required String key, required String value}) async {
    values[key] = value;
  }

  @override
  Future<void> removeItem({required String key}) async {
    values.remove(key);
  }
}

class _Repo extends Fake implements AuthRepository {
  final calls = <String>[];
  final google = Completer<void>();
  final sessions = StreamController<AuthUser?>.broadcast();
  AuthUser? saved;
  @override
  Stream<AuthUser?> get sessionChanges => sessions.stream;
  @override
  Future<AuthUser?> getSavedSession() async => saved;
  @override
  void cancelRecovery() {}
  @override
  Future<AuthUser?> signUp({
    required String name,
    required String phone,
    required String email,
    required String password,
  }) async {
    calls.addAll([name, phone, email]);
    return email == 'confirm@example.org'
        ? null
        : AuthUser(email: email, name: name, contactPhone: phone);
  }

  @override
  Future<AuthUser> signInWithPassword(String email, String password) async {
    if (email == 'missing@example.org') throw AccountNotFound();
    if (password == 'wrong') {
      throw const sb.AuthException('Bad login', code: 'invalid_credentials');
    }
    calls.add(email);
    return AuthUser(email: email);
  }

  @override
  Future<void> sendRecoveryCode(String email) async {
    calls.add(email);
  }

  @override
  Future<void> verifyRecoveryCode(String email, String code) async {
    calls.add(code);
  }

  @override
  Future<void> updatePassword(String password) async {
    calls.add('changed');
  }

  @override
  Future<void> sendOtp({required String phone, required String channel}) async {
    calls.add(channel);
  }

  @override
  Future<AuthUser> verifyOtp({
    required String phone,
    required String channel,
    required String code,
  }) async => AuthUser(phone: phone);
  @override
  Future<void> signInWithApple() async {
    calls.add('apple');
  }

  @override
  Future<void> signInWithGoogle() => google.future;
  @override
  Future<AuthUser> continueAsGuest() async => AuthUser.guest();
}

void main() {
  test('signup callback drops the account fragment and previous query', () {
    final redirect = AuthRemoteDataSource.signupRedirect(
      Uri.parse('http://127.0.0.1:8081/?old=1#account'),
    );
    expect(redirect.toString(), 'http://127.0.0.1:8081/?ofra_auth=signup');
    expect(redirect.hasFragment, isFalse);
  });

  test('password recovery callback uses the storefront origin', () {
    final redirect = AuthRemoteDataSource.recoveryRedirect(
      Uri.parse('https://ofrastore.com/?old=1#account'),
    );
    expect(redirect.toString(), 'https://ofrastore.com/?ofra_auth=recovery');
  });

  test(
    'signup HTTP 400 reports mail restrictions without exposing the response',
    () async {
      final api = sb.GoTrueClient(
        url: 'https://example.org/auth/v1',
        autoRefreshToken: false,
        asyncStorage: _MemoryStorage(),
        httpClient: MockClient(
          (request) async => http.Response(
            jsonEncode({
              'code': 400,
              'error_code': 'email_address_not_authorized',
              'msg': 'private@example.org',
            }),
            400,
            headers: {'content-type': 'application/json'},
          ),
        ),
      );
      addTearDown(api.dispose);
      final remote = AuthRemoteDataSource(Dio(), client: api);
      try {
        await remote.signUp(
          name: 'Test',
          phone: '+967777000000',
          email: 'a@example.org',
          password: 'example-password',
        );
        fail('Expected a rejected signup');
      } on sb.AuthException catch (error) {
        final text = authFailure(error).message;
        expect(text, contains('رابط التأكيد'));
        expect(text, isNot(contains('private@example.org')));
      }
      expect(
        authFailure(
          const sb.AuthException(
            'Invalid login credentials',
            statusCode: '400',
          ),
        ).message,
        contains('غير صحيحة'),
      );
      expect(
        authFailure(
          const sb.AuthException(
            'Email address not authorized',
            statusCode: '400',
          ),
        ).message,
        contains('رابط التأكيد'),
      );
    },
  );
  test(
    'Supabase password grant and Google PKCE return restore account once',
    () async {
      final grants = <String>[];
      final api = sb.GoTrueClient(
        url: 'https://example.org/auth/v1',
        autoRefreshToken: false,
        asyncStorage: _MemoryStorage(),
        httpClient: MockClient((request) async {
          final grant = request.url.queryParameters['grant_type']!;
          grants.add(grant);
          final body = jsonDecode(request.body);
          if (grant == 'pkce') {
            expect(body['auth_code'], 'fake-return');
            expect(body['code_verifier'], isNotEmpty);
          } else {
            expect(body['email'], 'a@example.org');
            expect(body['password'], 'example-password');
          }
          return http.Response(
            jsonEncode({
              'access_token': 'test-only',
              'token_type': 'bearer',
              'user': {
                'id': 'test-user',
                'email': 'a@example.org',
                'app_metadata': {
                  'provider': grant == 'pkce' ? 'google' : 'email',
                },
              },
            }),
            200,
            headers: {'content-type': 'application/json'},
          );
        }),
      );
      addTearDown(api.dispose);
      final remote = AuthRemoteDataSource(Dio(), client: api);
      expect(
        (await remote.signInWithPassword(
          'a@example.org',
          'example-password',
        )).channel,
        'email',
      );
      await api.getOAuthSignInUrl(provider: sb.OAuthProvider.google);
      remote.callback = Uri.parse(
        'https://example.org/?ofra_auth=google&code=fake-return',
      );
      expect((await remote.restore())?.channel, 'google');
      expect((await remote.restore())?.email, 'a@example.org');
      expect(grants, ['password', 'pkce']);
    },
  );
  test(
    'password recovery link keeps its token isolated from the login session',
    () async {
      final api = sb.GoTrueClient(
        url: 'https://example.org/auth/v1',
        autoRefreshToken: false,
        asyncStorage: _MemoryStorage(),
        httpClient: MockClient((request) async {
          if (request.url.path == '/auth/v1/logout') {
            expect(request.headers['Authorization'], 'Bearer recovery-only');
            return http.Response('{}', 200);
          }
          expect(request.url.path, '/auth/v1/token');
          expect(request.url.queryParameters['grant_type'], 'pkce');
          final body = jsonDecode(request.body);
          expect(body['auth_code'], 'recovery-code');
          expect(body['code_verifier'], isNotEmpty);
          return http.Response(
            jsonEncode({
              'access_token': 'recovery-only',
              'token_type': 'bearer',
              'user': {
                'id': 'recovery-user',
                'email': 'a@example.org',
                'app_metadata': {'provider': 'email'},
              },
            }),
            200,
            headers: {'content-type': 'application/json'},
          );
        }),
      );
      addTearDown(api.dispose);
      await api.getOAuthSignInUrl(provider: sb.OAuthProvider.google);

      final dio = Dio();
      RequestOptions? update;
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (options, handler) {
            update = options;
            handler.resolve(
              Response(requestOptions: options, statusCode: 200, data: {}),
            );
          },
        ),
      );
      final remote = AuthRemoteDataSource(
        dio,
        client: api,
        callback: Uri.parse(
          'https://ofrastore.com/?ofra_auth=recovery&code=recovery-code',
        ),
      );

      expect((await remote.restore())?.email, 'a@example.org');
      expect(api.currentSession, isNull);
      await remote.updatePassword('new-example-password');
      expect(update?.method, 'PUT');
      expect(update?.headers['Authorization'], 'Bearer recovery-only');
    },
  );
  late _Repo repo;
  late ProviderContainer scope;
  Future<void> open(
    WidgetTester t, {
    bool recoveryCallback = false,
    AuthUser? savedUser,
  }) async {
    repo = _Repo()..saved = savedUser;
    scope = ProviderContainer(
      overrides: [
        authRepositoryProvider.overrideWithValue(repo),
        authRecoveryCallbackProvider.overrideWithValue(recoveryCallback),
      ],
    );
    addTearDown(() async {
      scope.dispose();
      await repo.sessions.close();
    });
    await t.pumpWidget(
      UncontrolledProviderScope(
        container: scope,
        child: const MaterialApp(home: PhoneOtpScreen()),
      ),
    );
    await t.pumpAndSettle();
  }

  Future<void> tap(WidgetTester t, String label) async {
    final target = label == 'تسجيل الدخول'
        ? find.widgetWithText(ElevatedButton, label)
        : find.text(label).last;
    await t.pumpAndSettle();
    await t.ensureVisible(target);
    await t.pumpAndSettle();
    await t.tap(target);
    await t.pumpAndSettle();
  }

  Future<void> enter(WidgetTester t, String label, String value) =>
      t.enterText(find.byKey(ValueKey(label)), value);
  AuthState state() => scope.read(authViewModelProvider);

  testWidgets('recovery callback opens the new password form', (t) async {
    await open(
      t,
      recoveryCallback: true,
      savedUser: AuthUser(email: 'a@example.org'),
    );
    expect(state().step, AuthStep.newPassword);
    expect(find.text('حفظ كلمة المرور'), findsOneWidget);
    expect(find.byKey(const ValueKey('كلمة المرور الجديدة')), findsOneWidget);
  });

  testWidgets('Gmail typo is corrected only after confirmation', (t) async {
    await open(t);
    await enter(t, 'البريد الإلكتروني', 'customer@gmail.ccom');
    await t.pumpAndSettle();
    final field = find.byKey(const ValueKey('البريد الإلكتروني'));
    expect(t.widget<TextField>(field).controller!.text, 'customer@gmail.ccom');
    expect(
      t
          .widget<ElevatedButton>(
            find.widgetWithText(ElevatedButton, 'تسجيل الدخول'),
          )
          .onPressed,
      isNull,
    );
    await tap(t, 'التسجيل الآن');
    expect(
      t
          .widget<ElevatedButton>(
            find.widgetWithText(ElevatedButton, 'إنشاء الحساب'),
          )
          .onPressed,
      isNull,
    );
    await tap(t, 'تصحيح النطاق إلى gmail.com');
    expect(t.widget<TextField>(field).controller!.text, 'customer@gmail.com');
    expect(repo.calls, isEmpty);
    expect(
      t
          .widget<ElevatedButton>(
            find.widgetWithText(ElevatedButton, 'إنشاء الحساب'),
          )
          .onPressed,
      isNotNull,
    );
  });

  test(
    'signup passes profile data separately and waits for email confirmation',
    () async {
      final api = sb.GoTrueClient(
        url: 'https://example.org/auth/v1',
        autoRefreshToken: false,
        asyncStorage: _MemoryStorage(),
        httpClient: MockClient((request) async {
          expect(request.url.path, '/auth/v1/signup');
          final body = jsonDecode(request.body);
          expect(body['data'], {
            'full_name': 'Customer',
            'phone': '+967777000000',
          });
          expect(body['email'], 'a@example.org');
          expect(body['password'], 'example-password');
          return http.Response(
            jsonEncode({
              'id': 'new-id',
              'email': 'a@example.org',
              'app_metadata': {'provider': 'email'},
            }),
            200,
            headers: {'content-type': 'application/json'},
          );
        }),
      );
      addTearDown(api.dispose);
      final remote = AuthRemoteDataSource(Dio(), client: api);
      expect(
        await remote.signUp(
          name: 'Customer',
          phone: '+967777000000',
          email: 'a@example.org',
          password: 'example-password',
        ),
        isNull,
      );
    },
  );

  for (final confirm in [true, false]) {
    testWidgets('new customer registration with confirmation=$confirm', (
      t,
    ) async {
      await t.binding.setSurfaceSize(const Size(397, 509));
      addTearDown(() => t.binding.setSurfaceSize(null));
      await open(t);
      final address = confirm ? 'confirm@example.org' : 'missing@example.org';
      await enter(t, 'البريد الإلكتروني', address);
      await enter(t, 'كلمة المرور', 'old-password');
      await tap(t, confirm ? 'التسجيل الآن' : 'تسجيل الدخول');
      expect(find.text('إنشاء حساب جديد'), findsOneWidget);
      expect(
        t
            .widget<TextField>(find.byKey(const ValueKey('الاسم الكامل')))
            .autofillHints,
        isNull,
      );
      expect(
        t
            .widget<TextField>(find.byKey(const ValueKey('البريد الإلكتروني')))
            .autofillHints,
        isNull,
      );
      expect(
        t
            .widget<TextField>(find.byKey(const ValueKey('كلمة المرور')))
            .controller!
            .text,
        isEmpty,
      );
      await tap(t, 'إنشاء الحساب');
      expect(find.text('أدخل الاسم الكامل.'), findsOneWidget);
      await enter(t, 'الاسم الكامل', ' Customer ');
      if (confirm) await enter(t, 'رقم الهاتف (اختياري)', '777000000');
      await enter(t, 'كلمة المرور', 'example-password');
      await tap(t, 'إنشاء الحساب');
      expect(repo.calls, ['Customer', confirm ? '+967777000000' : '', address]);
      expect(state().step, confirm ? AuthStep.idle : AuthStep.authenticated);
      if (confirm) expect(find.textContaining('لتأكيد الحساب'), findsOneWidget);
    });
  }

  testWidgets('Email is primary and wrong credentials stay in Arabic', (
    t,
  ) async {
    await open(t);
    await enter(t, 'البريد الإلكتروني', ' TEST@example.com ');
    await enter(t, 'كلمة المرور', 'wrong');
    await t.tap(find.byTooltip('إظهار كلمة المرور'));
    await t.pump();
    expect(
      t
          .widget<TextField>(find.byKey(const ValueKey('كلمة المرور')))
          .obscureText,
      isFalse,
    );
    await tap(t, 'تسجيل الدخول');
    expect(find.textContaining('غير صحيحة'), findsOneWidget);
    await enter(t, 'كلمة المرور', 'example-password');
    await tap(t, 'تسجيل الدخول');
    expect(state().user?.email, 'test@example.com');
  });

  testWidgets('Recovery sends once, verifies inline and checks confirmation', (
    t,
  ) async {
    await open(t);
    await enter(t, 'البريد الإلكتروني', 'user@example.org');
    await tap(t, 'نسيت كلمة المرور؟');
    await tap(t, 'إرسال رمز التحقق');
    expect(state().resendSeconds, greaterThan(0));
    await scope
        .read(authViewModelProvider.notifier)
        .sendRecoveryCode('user@example.org');
    expect(repo.calls, ['user@example.org']);
    await enter(t, 'رمز التحقق', '123456');
    await tap(t, 'تحقق من الرمز');
    await enter(t, 'كلمة المرور الجديدة', 'new-password');
    await enter(t, 'تأكيد كلمة المرور الجديدة', 'different');
    await tap(t, 'حفظ كلمة المرور');
    expect(find.textContaining('غير متطابقتين'), findsOneWidget);
    await enter(t, 'تأكيد كلمة المرور الجديدة', 'new-password');
    await tap(t, 'حفظ كلمة المرور');
    expect(repo.calls, ['user@example.org', '123456', 'changed']);
    expect(find.textContaining('تم تغيير كلمة المرور'), findsOneWidget);
    expect(state().step, AuthStep.idle);
  });

  for (final method in ['sms', 'whatsapp']) {
    testWidgets('Switch to phone and verify $method', (t) async {
      await open(t);
      await tap(t, 'الدخول برقم الهاتف');
      if (method == 'sms') await tap(t, 'رسالة SMS');
      await enter(t, 'رقم الهاتف', '777000000');
      await tap(t, 'إرسال رمز التحقق');
      expect(repo.calls, [method]);
      await enter(t, 'رمز التحقق', '123456');
      await tap(t, 'تأكيد الدخول');
      expect(state().step, AuthStep.authenticated);
    });
  }

  testWidgets('Apple registration accepts a session without a phone', (
    t,
  ) async {
    await open(t);
    await tap(t, 'التسجيل الآن');
    await tap(t, 'تسجيل الدخول عبر Apple');
    expect(repo.calls, ['apple']);
    repo.sessions.add(
      const AuthUser(email: 'example@icloud.com', channel: 'apple'),
    );
    await t.pumpAndSettle();
    expect(state().step, AuthStep.authenticated);
    expect(state().user?.channel, 'apple');
  });

  testWidgets('Google shows progress then consumes the returned session', (
    t,
  ) async {
    await open(t);
    await t.tap(find.text('تسجيل الدخول عبر جوجل'));
    await t.pump();
    expect(state().googlePending, isTrue);
    repo.google.complete();
    await t.pumpAndSettle();
    repo.sessions.add(
      const AuthUser(email: 'user@example.org', channel: 'google'),
    );
    await t.pumpAndSettle();
    expect(state().user?.channel, 'google');
  });
  testWidgets('Disabled Google provider leaves guest browsing available', (
    t,
  ) async {
    await open(t);
    await t.tap(find.text('تسجيل الدخول عبر جوجل'));
    await t.pump();
    repo.google.completeError(
      const sb.AuthException('disabled', code: 'provider_disabled'),
    );
    await t.pumpAndSettle();
    expect(find.textContaining('غير مفعّلة'), findsOneWidget);
    await tap(t, 'تصفح المتجر كزائر');
    expect(state().step, AuthStep.guest);
  });
  test(
    'Redirect drops old query and hash, handles cancellation and throttling',
    () async {
      expect(
        AuthRemoteDataSource.googleRedirect(
          Uri.parse('http://localhost:8081/index.html?a=1#account'),
        ).toString(),
        'http://localhost:8081/index.html?ofra_auth=google',
      );
      final remote = AuthRemoteDataSource(
        Dio(),
        callback: Uri.parse(
          'https://example.org/?ofra_auth=google&error=access_denied',
        ),
      );
      await expectLater(remote.restore(), throwsA(isA<OtpFailure>()));
      expect(
        authFailure(const sb.AuthException('busy', statusCode: '429'))
            .retryAfter,
        60,
      );
      expect(
        authFailure(TimeoutException('timeout')).message,
        contains('الإنترنت'),
      );
    },
  );
  test(
    'Recovery uses email OTP and only updates after successful verification',
    () async {
      final api = sb.GoTrueClient(
        url: 'https://example.org/auth/v1',
        flowType: sb.AuthFlowType.implicit,
        autoRefreshToken: false,
        httpClient: MockClient((request) async {
          expect(request.url.path, '/auth/v1/recover');
          expect(jsonDecode(request.body)['email'], 'a@example.org');
          return http.Response(
            '{}',
            200,
            headers: {'content-type': 'application/json'},
          );
        }),
      );
      addTearDown(api.dispose);
      final dio = Dio();
      final calls = <RequestOptions>[];
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (r, h) {
            calls.add(r);
            h.resolve(
              Response(
                requestOptions: r,
                statusCode: 200,
                data: {
                  'access_token': 'test-only',
                  'user': {'email': 'a@example.org'},
                },
              ),
            );
          },
        ),
      );
      final remote = AuthRemoteDataSource(dio, client: api);
      await remote.sendRecoveryCode('a@example.org');
      await expectLater(
        remote.updatePassword('example-password'),
        throwsA(isA<OtpFailure>()),
      );
      await remote.verifyRecoveryCode('a@example.org', '123456');
      expect(calls.first.data['type'], 'recovery');
      await remote.updatePassword('example-password');
      expect(calls.last.method, 'PUT');
      expect(calls.last.uri.path, '/auth/v1/user');
      expect(calls.last.headers['Authorization'], 'Bearer test-only');
      expect(api.currentSession, isNull);
      await expectLater(
        remote.updatePassword('example-password'),
        throwsA(isA<OtpFailure>()),
      );
    },
  );
}
