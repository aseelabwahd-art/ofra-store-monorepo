import '../models/auth_user.dart';

abstract class AuthRepository {
  Future<AuthUser?> signUp({
    required String name,
    required String phone,
    required String email,
    required String password,
  });
  Future<AuthUser> signInWithPassword(String email, String password);
  Future<void> sendRecoveryCode(String email);
  Future<void> verifyRecoveryCode(String email, String code);
  Future<void> updatePassword(String password);
  void cancelRecovery();
  Future<void> signInWithGoogle();
  Future<void> signInWithApple();
  Future<String> accountToken();
  Stream<AuthUser?> get sessionChanges;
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
