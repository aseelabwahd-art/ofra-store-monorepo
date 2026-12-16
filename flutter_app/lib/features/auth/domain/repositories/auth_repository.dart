import '../models/auth_user.dart';

abstract class AuthRepository {
  Future<void> sendOtp({
    required String phone,
    required String channel, // 'whatsapp' | 'sms'
  });

  Future<AuthUser> verifyOtp({
    required String phone,
    required String code,
    required String channel,
  });

  Future<AuthUser> continueAsGuest();
  Future<AuthUser?> getSavedSession();
  Future<bool> authenticateWithBiometrics();
  Future<void> signOut();
}
