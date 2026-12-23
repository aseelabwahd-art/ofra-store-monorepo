import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/dio_client.dart';
import '../../data/datasources/auth_remote_datasource.dart';
import '../../data/repositories/auth_repository_impl.dart';
import '../../domain/models/auth_user.dart';
import '../../domain/repositories/auth_repository.dart';

enum AuthStep {
  idle,
  register,
  otpSent,
  recovery,
  recoveryCode,
  newPassword,
  authenticated,
  guest,
}

class AuthState {
  final AuthStep step;
  final bool phoneMode, busy;
  final String? pendingProvider;
  bool get googlePending => pendingProvider == 'جوجل';
  final String channel, phone, email;
  final int resendSeconds;
  final AuthUser? user;
  final String? errorMessage, notice;

  const AuthState({
    this.step = AuthStep.idle,
    this.phoneMode = false,
    this.busy = false,
    this.pendingProvider,
    this.channel = 'whatsapp',
    this.phone = '',
    this.email = '',
    this.resendSeconds = 0,
    this.user,
    this.errorMessage,
    this.notice,
  });

  AuthState change({
    AuthStep? step,
    bool? phoneMode,
    bool? busy,
    String? pendingProvider,
    String? channel,
    String? phone,
    String? email,
    int? resendSeconds,
    String? error,
    String? notice,
    bool keepMessages = false,
  }) => AuthState(
    step: step ?? this.step,
    phoneMode: phoneMode ?? this.phoneMode,
    busy: busy ?? this.busy,
    pendingProvider: (busy ?? this.busy)
        ? pendingProvider ?? this.pendingProvider
        : null,
    channel: channel ?? this.channel,
    phone: phone ?? this.phone,
    email: email ?? this.email,
    resendSeconds: resendSeconds ?? this.resendSeconds,
    errorMessage: keepMessages ? errorMessage : error,
    notice: keepMessages ? this.notice : notice,
    user: user,
  );
}

final authRepositoryProvider = Provider<AuthRepository>(
  (ref) => AuthRepositoryImpl(AuthRemoteDataSource(DioClient.create())),
);
final authRecoveryCallbackProvider = Provider<bool>((ref) => false);

String? suggestedEmail(String input) {
  final address = input.trim();
  if (!address.toLowerCase().endsWith('@gmail.ccom')) return null;
  return '${address.substring(0, address.lastIndexOf('@'))}@gmail.com';
}

class AuthViewModel extends Notifier<AuthState> {
  Timer? _timer;
  bool _recoveryCallbackHandled = false;
  AuthRepository get _repo => ref.read(authRepositoryProvider);

  @override
  AuthState build() {
    final repo = ref.watch(authRepositoryProvider);
    final recoveryCallback = ref.watch(authRecoveryCallbackProvider);
    var active = true;
    final changes = repo.sessionChanges.listen(
      (user) {
        if (!ref.mounted) return;
        if (user != null) {
          if (recoveryCallback && !_recoveryCallbackHandled) {
            _showPasswordRecovery(user);
          } else {
            _authenticated(user);
          }
        } else if (state.step == AuthStep.authenticated) {
          state = const AuthState();
        }
      },
      onError: (Object error) {
        if (ref.mounted) _failure(error);
      },
    );
    ref.onDispose(() {
      active = false;
      changes.cancel();
      _timer?.cancel();
      repo.cancelRecovery();
    });
    Future.microtask(() async {
      if (!active) return;
      try {
        final saved = await repo.getSavedSession();
        if (!active ||
            !ref.mounted ||
            state.step == AuthStep.authenticated ||
            state.step == AuthStep.newPassword) {
          return;
        }
        if (saved != null && !saved.isGuest) {
          if (recoveryCallback && !_recoveryCallbackHandled) {
            _showPasswordRecovery(saved);
          } else {
            _authenticated(saved);
          }
        } else {
          state = state.change(busy: false);
        }
      } catch (e) {
        if (active && ref.mounted) _failure(e);
      }
    });
    return const AuthState(busy: true);
  }

  void _authenticated(AuthUser user) {
    _recoveryCallbackHandled = true;
    _timer?.cancel();
    _repo.cancelRecovery();
    state = AuthState(step: AuthStep.authenticated, user: user);
  }

  void _showPasswordRecovery(AuthUser user) {
    _recoveryCallbackHandled = true;
    _timer?.cancel();
    state = AuthState(
      step: AuthStep.newPassword,
      email: user.email ?? '',
      notice: 'تم التحقق من رابط الاستعادة. اختر كلمة مرور جديدة.',
    );
  }

  void _failure(Object error) {
    final failure = authFailure(error);
    state = state.change(busy: false, error: failure.message);
    if (failure.retryAfter > 0) _startCooldown(failure.retryAfter);
  }

  Future<void> _run(Future<void> Function() action, {String? provider}) async {
    if (state.busy) return;
    state = state.change(busy: true, pendingProvider: provider);
    try {
      await action();
    } catch (e) {
      if (ref.mounted) _failure(e);
    }
  }

  void switchMode(bool phone) {
    if (state.busy) return;
    _recoveryCallbackHandled = true;
    _repo.cancelRecovery();
    state = state.change(step: AuthStep.idle, phoneMode: phone);
  }

  void setChannel(String channel) {
    if (!state.busy && state.step != AuthStep.otpSent) {
      state = state.change(channel: channel);
    }
  }

  void _startCooldown([int seconds = 60]) {
    _timer?.cancel();
    state = state.change(resendSeconds: seconds, keepMessages: true);
    _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (state.resendSeconds <= 1) timer.cancel();
      state = state.change(
        resendSeconds: state.resendSeconds - 1,
        keepMessages: true,
      );
    });
  }

  String _email(String input) {
    final email = input.trim().toLowerCase();
    if (suggestedEmail(email) != null) {
      throw const OtpFailure('راجع كتابة نطاق البريد الإلكتروني.');
    }
    if (!RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(email)) {
      throw const OtpFailure('أدخل بريداً إلكترونياً صالحاً.');
    }
    return email;
  }

  String _code(String input) {
    if (!RegExp(r'^[0-9]{4,10}$').hasMatch(input.trim())) {
      throw const OtpFailure('أدخل رمز التحقق المرسل إليك.');
    }
    return input.trim();
  }

  void startRegistration() {
    if (state.busy) return;
    state = state.change(step: AuthStep.register, phoneMode: false);
  }

  Future<void> register(
    String name,
    String phone,
    String email,
    String password,
  ) => _run(() async {
    if (name.trim().isEmpty) throw const OtpFailure('أدخل الاسم الكامل.');
    final number = phone.trim().isEmpty
        ? ''
        : AuthRemoteDataSource.normalizePhone(phone);
    final address = _email(email);
    if (password.length < 8) {
      throw const OtpFailure('استخدم ثمانية أحرف على الأقل.');
    }
    final user = await _repo.signUp(
      name: name.trim(),
      phone: number,
      email: address,
      password: password,
    );
    if (!ref.mounted || state.step == AuthStep.authenticated) return;
    if (user != null) {
      _authenticated(user);
    } else {
      state = state.change(
        step: AuthStep.idle,
        busy: false,
        email: address,
        notice: 'راجع بريدك الإلكتروني لتأكيد الحساب، ثم سجّل الدخول. إذا كان لديك حساب بالفعل، يمكنك تسجيل الدخول مباشرة.',
      );
    }
  });

  Future<void> signInWithPassword(String email, String password) =>
      _run(() async {
        final address = _email(email);
        if (password.isEmpty) throw const OtpFailure('أدخل كلمة المرور.');
        try {
          final user = await _repo.signInWithPassword(address, password);
          if (ref.mounted) _authenticated(user);
        } on AccountNotFound {
          if (!ref.mounted) return;
          state = state.change(
            step: AuthStep.register,
            busy: false,
            email: address,
            notice: 'أكمل بياناتك لإنشاء حساب جديد.',
          );
        }
      });

  void startRecovery() {
    if (!state.busy) state = state.change(step: AuthStep.recovery);
  }

  Future<void> sendRecoveryCode(String email) async {
    if (state.resendSeconds > 0) return;
    await _run(() async {
      final address = _email(email);
      await _repo.sendRecoveryCode(address);
      if (!ref.mounted) return;
      state = state.change(
        busy: false,
        email: address,
        step: AuthStep.recoveryCode,
        notice: 'إذا كان البريد مسجلاً فسيصلك رمز التحقق. تحقق من البريد غير المرغوب فيه أيضاً.',
      );
      _startCooldown();
    });
  }

  Future<void> verifyRecoveryCode(String code) => _run(() async {
    await _repo.verifyRecoveryCode(state.email, _code(code));
    if (ref.mounted) {
      state = state.change(
        step: AuthStep.newPassword,
        busy: false,
        notice: 'تم التحقق من البريد. اختر كلمة مرور جديدة.',
      );
    }
  });

  Future<void> updatePassword(String password, String confirmation) =>
      _run(() async {
        if (password.length < 8) {
          throw const OtpFailure('استخدم ثمانية أحرف على الأقل.');
        }
        if (password != confirmation) {
          throw const OtpFailure('كلمتا المرور غير متطابقتين.');
        }
        await _repo.updatePassword(password);
        if (!ref.mounted) return;
        _recoveryCallbackHandled = true;
        _timer?.cancel();
        state = const AuthState(
          notice: 'تم تغيير كلمة المرور. سجّل الدخول بكلمة المرور الجديدة.',
        );
      });

  Future<void> sendOtp(String phone) async {
    if (state.resendSeconds > 0) return;
    await _run(() async {
      await _repo.sendOtp(phone: phone.trim(), channel: state.channel);
      if (!ref.mounted) return;
      state = state.change(
        step: AuthStep.otpSent,
        busy: false,
        phone: phone.trim(),
        notice: 'تم إرسال الرمز إلى هاتفك.',
      );
      _startCooldown();
    });
  }

  Future<void> verifyOtp(String code) => _run(() async {
    final user = await _repo.verifyOtp(
      phone: state.phone,
      code: _code(code),
      channel: state.channel,
    );
    if (ref.mounted) _authenticated(user);
  });

  Future<void> signInWithGoogle() => _oauth('جوجل', _repo.signInWithGoogle);
  Future<void> signInWithApple() => _oauth('Apple', _repo.signInWithApple);

  Future<void> _oauth(String label, Future<void> Function() launch) =>
      _run(() async {
        await launch();
        if (ref.mounted && state.step != AuthStep.authenticated) {
          state = state.change(
            busy: false,
            notice: 'أكمل تسجيل الدخول في صفحة $label.',
          );
        }
      }, provider: label);

  Future<void> continueAsGuest() => _run(() async {
    final guest = await _repo.continueAsGuest();
    if (!ref.mounted) return;
    _timer?.cancel();
    state = AuthState(step: AuthStep.guest, user: guest);
  });

  Future<void> signOut() => _run(() async {
    await _repo.signOut();
    if (ref.mounted) state = const AuthState();
  });
}

final authViewModelProvider = NotifierProvider<AuthViewModel, AuthState>(
  AuthViewModel.new,
);
