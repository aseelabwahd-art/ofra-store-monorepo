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

  AuthRepositoryImpl(
    this._remote, {
    FlutterSecureStorage? storage,
    LocalAuthentication? localAuth,
  })  : _storage = storage ?? const FlutterSecureStorage(),
        _localAuth = localAuth ?? LocalAuthentication();

  @override
  Future<void> sendOtp({
    required String phone,
    required String channel,
  }) {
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

    final token = data['token']?.toString();
    if (token != null && token.isNotEmpty) {
      await _storage.write(key: _tokenKey, value: token);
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
    final guest = AuthUser.guest();
    await _storage.write(key: _sessionKey, value: jsonEncode(guest.toJson()));
    return guest;
  }

  @override
  Future<AuthUser?> getSavedSession() async {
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
    await _storage.delete(key: _sessionKey);
    await _storage.delete(key: _tokenKey);
  }
}
