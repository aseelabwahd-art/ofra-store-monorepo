import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:local_auth/local_auth.dart';

import '../../domain/models/auth_user.dart';
import '../../domain/repositories/auth_repository.dart';
import '../datasources/auth_remote_datasource.dart';

class AuthRepositoryImpl implements AuthRepository {
  final AuthRemoteDataSource _remote;
  final FlutterSecureStorage _storage;
  final LocalAuthentication _localAuth;

  static const _sessionKey = 'ofra_auth_session_v1';
  static const _tokenKey = 'ofra_auth_token_v1';

  @override
  Future<String> accountToken() async {
    final session = await _remote.client?.getSession();
    final token = session?.accessToken ?? await _storage.read(key: _tokenKey);
    if (token == null || token.isEmpty) {
      throw StateError('يرجى تسجيل الدخول مجدداً');
    }
    return token;
  }

  @override
  Stream<AuthUser?> get sessionChanges => _remote.sessionChanges;
  @override
  Future<AuthUser?> signUp({
    required String name,
    required String phone,
    required String email,
    required String password,
  }) => _remote.signUp(
    name: name,
    phone: phone,
    email: email,
    password: password,
  );

  @override
  Future<AuthUser> signInWithPassword(String email, String password) =>
      _remote.signInWithPassword(email, password);
  @override
  Future<void> sendRecoveryCode(String email) =>
      _remote.sendRecoveryCode(email);
  @override
  Future<void> verifyRecoveryCode(String email, String code) =>
      _remote.verifyRecoveryCode(email, code);
  @override
  Future<void> updatePassword(String password) =>
      _remote.updatePassword(password);
  @override
  void cancelRecovery() => _remote.cancelRecovery();
  @override
  Future<void> signInWithApple() => _remote.signInWithApple();

  @override
  Future<void> signInWithGoogle() => _remote.signInWithGoogle();

  AuthRepositoryImpl(
    this._remote, {
    FlutterSecureStorage? storage,
    LocalAuthentication? localAuth,
  }) : _storage = storage ?? const FlutterSecureStorage(),
       _localAuth = localAuth ?? LocalAuthentication();

  @override
  Future<void> sendOtp({required String phone, required String channel}) {
    return _remote.requestOtp(phone: phone, channel: channel);
  }

  @override
  Future<AuthUser> verifyOtp({
    required String phone,
    required String code,
    required String channel,
  }) async {
    final data = await _remote.confirmOtp(
      phone: phone,
      code: code,
      channel: channel,
    );

    final session = await _remote.restore();
    if (session != null) return session;
    final token = data['token']?.toString();
    if (token != null && token.isNotEmpty) {
      await _storage.write(key: _tokenKey, value: token);
    } else {
      await _storage.delete(key: _tokenKey);
    }

    final user = AuthUser(
      id: data['user_id']?.toString() ?? data['id']?.toString(),
      phone: data['phone']?.toString() ?? phone.trim(),
      isGuest: false,
      channel: channel,
      verifiedAt: DateTime.now(),
    );

    await _storage.write(key: _sessionKey, value: jsonEncode(user.toJson()));
    return user;
  }

  @override
  Future<AuthUser> continueAsGuest() async {
    await _storage.delete(key: _tokenKey);
    _remote.cancelRecovery();
    final guest = AuthUser.guest();
    await _storage.write(key: _sessionKey, value: jsonEncode(guest.toJson()));
    return guest;
  }

  @override
  Future<AuthUser?> getSavedSession() async {
    final user = await _remote.restore();
    if (user != null) return user;
    final raw = await _storage.read(key: _sessionKey);
    if (raw == null || raw.isEmpty) return null;
    final decoded = jsonDecode(raw);
    if (decoded is Map<String, dynamic>) {
      return AuthUser.fromJson(decoded);
    }
    if (decoded is Map) {
      return AuthUser.fromJson(Map<String, dynamic>.from(decoded));
    }
    return null;
  }

  @override
  Future<bool> authenticateWithBiometrics() async {
    try {
      final canCheck = await _localAuth.canCheckBiometrics;
      final isSupported = await _localAuth.isDeviceSupported();
      if (!canCheck || !isSupported) return false;

      return await _localAuth.authenticate(
        localizedReason: 'تأكيد الهوية للوصول إلى حسابك في أوفرا ستور',
      );
    } catch (_) {
      return false;
    }
  }

  @override
  Future<void> signOut() async {
    _remote.cancelRecovery();
    await _remote.client?.signOut();
    await _storage.delete(key: _sessionKey);
    await _storage.delete(key: _tokenKey);
  }
}
