import 'dart:async';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/network/dio_client.dart';
import '../../data/datasources/auth_remote_datasource.dart';
import '../../data/repositories/auth_repository_impl.dart';
import '../../domain/models/auth_user.dart';
import '../../domain/repositories/auth_repository.dart';

enum AuthStep {
  idle,
  sendingOtp,
  otpSent,
  verifyingOtp,
  authenticated,
  guest,
  error,
}

class AuthState {
  final AuthStep step;
  final String channel; // 'whatsapp' | 'sms'
  final String phone;
  final int resendSeconds;
  final AuthUser? user;
  final String? errorMessage;

  const AuthState({
    this.step = AuthStep.idle,
    this.channel = 'whatsapp',
    this.phone = '',
    this.resendSeconds = 0,
    this.user,
    this.errorMessage,
  });

  AuthState copyWith({
    AuthStep? step,
    String? channel,
    String? phone,
    int? resendSeconds,
    AuthUser? user,
    String? errorMessage,
    bool clearError = false,
  }) {
    return AuthState(
      step: step ?? this.step,
      channel: channel ?? this.channel,
      phone: phone ?? this.phone,
      resendSeconds: resendSeconds ?? this.resendSeconds,
      user: user ?? this.user,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

final authRepositoryProvider = Provider<AuthRepository>((ref) {
  final dio = DioClient.create();
  final remote = AuthRemoteDataSource(dio);
  return AuthRepositoryImpl(remote);
});

class AuthViewModel extends Notifier<AuthState> {
  Timer? _timer;

  @override
  AuthState build() {
    ref.onDispose(() => _timer?.cancel());
    Future.microtask(_loadInitialSession);
    return const AuthState();
  }

  Future<void> _loadInitialSession() async {
    final repo = ref.read(authRepositoryProvider);
    final saved = await repo.getSavedSession();
    if (saved == null) return;
    if (saved.isGuest) {
      state = state.copyWith(step: AuthStep.guest, user: saved, clearError: true);
    } else {
      state = state.copyWith(
        step: AuthStep.authenticated,
        phone: saved.phone ?? '',
        user: saved,
        clearError: true,
      );
    }
  }

  void setChannel(String channel) {
    state = state.copyWith(channel: channel, clearError: true);
  }

  void _startCooldown([int seconds = 60]) {
    _timer?.cancel();
    state = state.copyWith(resendSeconds: seconds);
    _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (state.resendSeconds <= 1) {
        timer.cancel();
        state = state.copyWith(resendSeconds: 0);
      } else {
        state = state.copyWith(resendSeconds: state.resendSeconds - 1);
      }
    });
  }

  Future<void> sendOtp(String phone) async {
    final cleanPhone = phone.trim();
    if (cleanPhone.length < 7) {
      state = state.copyWith(
        step: AuthStep.error,
        errorMessage: 'يرجى إدخال رقم هاتف صحيح.',
      );
      return;
    }

    state = state.copyWith(
      step: AuthStep.sendingOtp,
      phone: cleanPhone,
      clearError: true,
    );

    try {
      await ref.read(authRepositoryProvider).sendOtp(
            phone: cleanPhone,
            channel: state.channel,
          );
      _startCooldown(60);
      state = state.copyWith(step: AuthStep.otpSent, clearError: true);
    } catch (e) {
      state = state.copyWith(
        step: AuthStep.error,
        errorMessage: 'تعذر إرسال رمز التحقق: $e',
      );
    }
  }

  Future<void> verifyOtp(String code) async {
    final cleanCode = code.trim();
    if (cleanCode.length < 4) {
      state = state.copyWith(
        step: AuthStep.error,
        errorMessage: 'يرجى إدخال رمز التحقق الصحيح.',
      );
      return;
    }

    state = state.copyWith(step: AuthStep.verifyingOtp, clearError: true);

    try {
      final user = await ref.read(authRepositoryProvider).verifyOtp(
            phone: state.phone,
            code: cleanCode,
            channel: state.channel,
          );
      _timer?.cancel();
      state = state.copyWith(
        step: AuthStep.authenticated,
        user: user,
        resendSeconds: 0,
        clearError: true,
      );
    } catch (e) {
      state = state.copyWith(
        step: AuthStep.error,
        errorMessage: 'فشل التحقق من الرمز: $e',
      );
    }
  }

  Future<void> continueAsGuest() async {
    final guest = await ref.read(authRepositoryProvider).continueAsGuest();
    state = state.copyWith(
      step: AuthStep.guest,
      user: guest,
      clearError: true,
    );
  }

  Future<void> signOut() async {
    await ref.read(authRepositoryProvider).signOut();
    _timer?.cancel();
    state = const AuthState(step: AuthStep.idle);
  }
}

final authViewModelProvider = NotifierProvider<AuthViewModel, AuthState>(
  AuthViewModel.new,
);
