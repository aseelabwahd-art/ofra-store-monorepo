import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/theme/app_theme.dart';
import '../viewmodels/auth_viewmodel.dart';

class PhoneOtpScreen extends ConsumerStatefulWidget {
  final VoidCallback? onAuthenticatedOrGuest;
  const PhoneOtpScreen({super.key, this.onAuthenticatedOrGuest});
  @override
  ConsumerState<PhoneOtpScreen> createState() => _PhoneOtpScreenState();
}

class _PhoneOtpScreenState extends ConsumerState<PhoneOtpScreen> {
  final name = TextEditingController(),
      email = TextEditingController(),
      password = TextEditingController(),
      phone = TextEditingController(),
      code = TextEditingController(),
      confirmation = TextEditingController();
  final visible = <String>{};
  @override
  void initState() {
    super.initState();
    final initial = ref.read(authViewModelProvider);
    email.text = initial.email;
    phone.text = initial.phone;
  }

  @override
  void dispose() {
    for (final c in [name, email, password, phone, code, confirmation]) {
      c.dispose();
    }
    super.dispose();
  }

  void clearSecrets() {
    code.clear();
    password.clear();
    confirmation.clear();
    visible.clear();
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(authViewModelProvider);
    final vm = ref.read(authViewModelProvider.notifier);
    ref.listen<AuthState>(authViewModelProvider, (old, next) {
      if (old?.step == next.step) return;
      if (next.step == AuthStep.authenticated || next.step == AuthStep.guest) {
        widget.onAuthenticatedOrGuest?.call();
      }
      if (next.step == AuthStep.register ||
          next.step == AuthStep.idle ||
          next.step == AuthStep.newPassword) {
        clearSecrets();
      }
    });
    final busy = state.busy;
    final mobile = state.phoneMode;
    final sent =
        state.step == AuthStep.otpSent || state.step == AuthStep.recoveryCode;
    final registering = state.step == AuthStep.register;
    final reset = state.step == AuthStep.newPassword;
    final correction = mobile || reset || sent
        ? null
        : suggestedEmail(email.text);
    final recovery =
        state.step == AuthStep.recovery ||
        state.step == AuthStep.recoveryCode ||
        reset;
    void mode(bool usePhone) {
      clearSecrets();
      vm.switchMode(usePhone);
    }

    Widget field(
      TextEditingController controller,
      String label,
      IconData icon,
      TextInputType type,
      String? hint, {
      bool secret = false,
      bool locked = false,
    }) {
      final hidden = secret && !visible.contains(label);
      final privateIdentityField = controller == name || controller == email;
      return Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: TextField(
          key: ValueKey(label),
          controller: controller,
          onChanged: controller == email ? (_) => setState(() {}) : null,
          enabled: !busy && !locked,
          keyboardType: type,
          textDirection: controller == name
              ? TextDirection.rtl
              : TextDirection.ltr,
          obscureText: hidden,
          autocorrect: false,
          enableSuggestions: !secret && !privateIdentityField,
          autofillHints: privateIdentityField || hint == null ? null : [hint],
          decoration: InputDecoration(
            labelText: label,
            prefixIcon: Icon(icon),
            suffixIcon: secret
                ? IconButton(
                    tooltip: hidden ? 'إظهار كلمة المرور' : 'إخفاء كلمة المرور',
                    onPressed: () => setState(() {
                      if (!visible.remove(label)) visible.add(label);
                    }),
                    icon: Icon(
                      hidden
                          ? Icons.visibility_outlined
                          : Icons.visibility_off_outlined,
                    ),
                  )
                : null,
          ),
        ),
      );
    }

    Widget secret(TextEditingController c, String label) => field(
      c,
      label,
      Icons.lock_outline,
      TextInputType.visiblePassword,
      reset || registering ? AutofillHints.newPassword : AutofillHints.password,
      secret: true,
    );
    Widget action(String title, VoidCallback? fn) => ElevatedButton(
      onPressed: busy || correction != null ? null : fn,
      child: Text(title),
    );
    final send = state.resendSeconds > 0
        ? 'إعادة الإرسال خلال ${state.resendSeconds} ثانية'
        : sent
        ? 'إعادة إرسال الرمز'
        : 'إرسال رمز التحقق';
    final VoidCallback? request = busy || state.resendSeconds > 0
        ? null
        : () {
            code.clear();
            if (mobile) {
              vm.sendOtp(phone.text);
            } else {
              vm.sendRecoveryCode(email.text);
            }
          };
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        appBar: AppBar(
          title: Text(
            registering
                ? 'إنشاء حساب جديد'
                : recovery
                ? 'استعادة كلمة المرور'
                : 'تسجيل الدخول',
          ),
        ),
        body: SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 20),
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 440),
                child: AutofillGroup(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (state.step == AuthStep.idle && state.notice != null)
                        Semantics(
                          liveRegion: true,
                          child: Text(
                            state.notice!,
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                              color: AppColors.successGreen,
                            ),
                          ),
                        ),
                      if (!registering && !recovery && !sent)
                        TextButton(
                          onPressed: busy ? null : vm.startRegistration,
                          child: const Wrap(
                            alignment: WrapAlignment.center,
                            children: [
                              Text('عميل جديد؟ '),
                              Text(
                                'التسجيل الآن',
                                style: TextStyle(
                                  fontWeight: FontWeight.bold,
                                  decoration: TextDecoration.underline,
                                ),
                              ),
                            ],
                          ),
                        ),
                      if (busy)
                        const LinearProgressIndicator(
                          color: AppColors.metallicGold,
                        ),
                      if (registering) ...[
                        field(
                          name,
                          'الاسم الكامل',
                          Icons.person_outline,
                          TextInputType.name,
                          AutofillHints.name,
                        ),
                        field(
                          phone,
                          'رقم الهاتف (اختياري)',
                          Icons.phone_outlined,
                          TextInputType.phone,
                          AutofillHints.telephoneNumber,
                        ),
                      ],
                      if (mobile) ...[
                        SegmentedButton<String>(
                          segments: const [
                            ButtonSegment(
                              value: 'whatsapp',
                              label: Text('واتساب'),
                            ),
                            ButtonSegment(
                              value: 'sms',
                              label: Text('رسالة SMS'),
                            ),
                          ],
                          selected: {state.channel},
                          onSelectionChanged: busy || sent
                              ? null
                              : (s) => vm.setChannel(s.first),
                        ),
                        const SizedBox(height: 16),
                        field(
                          phone,
                          'رقم الهاتف',
                          Icons.phone_outlined,
                          TextInputType.phone,
                          AutofillHints.telephoneNumber,
                          locked: sent,
                        ),
                      ] else if (!reset) ...[
                        field(
                          email,
                          'البريد الإلكتروني',
                          Icons.email_outlined,
                          TextInputType.emailAddress,
                          AutofillHints.email,
                          locked: sent,
                        ),
                        if (correction != null)
                          Semantics(
                            liveRegion: true,
                            child: Column(
                              children: [
                                const Text(
                                  'يبدو أن هناك حرفًا زائدًا في نطاق البريد الإلكتروني.',
                                ),
                                TextButton(
                                  onPressed: busy
                                      ? null
                                      : () => setState(() {
                                          email.text = correction;
                                        }),
                                  child: const Text(
                                    'تصحيح النطاق إلى gmail.com',
                                  ),
                                ),
                              ],
                            ),
                          ),
                        if (!recovery) ...[
                          secret(password, 'كلمة المرور'),
                          if (registering)
                            action(
                              'إنشاء الحساب',
                              () => vm.register(
                                name.text,
                                phone.text,
                                email.text,
                                password.text,
                              ),
                            )
                          else ...[
                            action(
                              'تسجيل الدخول',
                              () => vm.signInWithPassword(
                                email.text,
                                password.text,
                              ),
                            ),
                            TextButton(
                              onPressed: busy
                                  ? null
                                  : () {
                                      clearSecrets();
                                      vm.startRecovery();
                                    },
                              child: const Text('نسيت كلمة المرور؟'),
                            ),
                          ],
                        ],
                      ],
                      if (reset) ...[
                        secret(password, 'كلمة المرور الجديدة'),
                        secret(confirmation, 'تأكيد كلمة المرور الجديدة'),
                        action(
                          'حفظ كلمة المرور',
                          () => vm.updatePassword(
                            password.text,
                            confirmation.text,
                          ),
                        ),
                      ] else if (recovery || mobile) ...[
                        if (sent) ...[
                          field(
                            code,
                            'رمز التحقق',
                            Icons.pin_outlined,
                            TextInputType.number,
                            AutofillHints.oneTimeCode,
                          ),
                          action(
                            mobile ? 'تأكيد الدخول' : 'تحقق من الرمز',
                            () => mobile
                                ? vm.verifyOtp(code.text)
                                : vm.verifyRecoveryCode(code.text),
                          ),
                          TextButton(onPressed: request, child: Text(send)),
                        ] else
                          action(send, request),
                      ],
                      if (registering || recovery || sent)
                        TextButton(
                          onPressed: busy ? null : () => mode(mobile),
                          child: Text(
                            mobile
                                ? 'تغيير رقم الهاتف'
                                : 'العودة لتسجيل الدخول',
                          ),
                        ),
                      if (state.errorMessage != null ||
                          (state.step != AuthStep.idle && state.notice != null))
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 10),
                          child: Semantics(
                            liveRegion: true,
                            child: Text(
                              state.errorMessage ?? state.notice!,
                              textAlign: TextAlign.center,
                              style: TextStyle(
                                fontWeight: FontWeight.w600,
                                color: state.errorMessage == null
                                    ? AppColors.successGreen
                                    : AppColors.errorRed,
                              ),
                            ),
                          ),
                        ),
                      if (!mobile && !recovery && !sent) ...[
                        const Row(
                          children: [
                            Expanded(child: Divider()),
                            Padding(
                              padding: EdgeInsets.all(12),
                              child: Text('أو'),
                            ),
                            Expanded(child: Divider()),
                          ],
                        ),
                        OutlinedButton.icon(
                          onPressed: busy ? null : vm.signInWithGoogle,
                          style: OutlinedButton.styleFrom(
                            minimumSize: const Size(0, 48),
                          ),
                          icon: const Text(
                            'G',
                            style: TextStyle(
                              fontSize: 20,
                              fontWeight: FontWeight.w800,
                              color: Color(0xff2458ac),
                            ),
                          ),
                          label: Text(
                            state.googlePending
                                ? 'جارٍ فتح جوجل…'
                                : 'تسجيل الدخول عبر جوجل',
                          ),
                        ),
                        const SizedBox(height: 8),
                        OutlinedButton.icon(
                          onPressed: busy ? null : vm.signInWithApple,
                          style: OutlinedButton.styleFrom(
                            minimumSize: const Size(0, 48),
                          ),
                          icon: const Icon(Icons.apple),
                          label: Text(
                            state.pendingProvider == 'Apple'
                                ? 'جارٍ فتح Apple…'
                                : 'تسجيل الدخول عبر Apple',
                          ),
                        ),
                      ],
                      if (!registering && !recovery && !sent)
                        TextButton.icon(
                          onPressed: busy ? null : () => mode(!mobile),
                          icon: Icon(
                            mobile
                                ? Icons.email_outlined
                                : Icons.phone_outlined,
                          ),
                          label: Text(
                            mobile
                                ? 'العودة للبريد الإلكتروني'
                                : 'الدخول برقم الهاتف',
                          ),
                        ),
                      const SizedBox(height: 12),
                      TextButton.icon(
                        onPressed: busy ? null : vm.continueAsGuest,
                        icon: const Icon(Icons.explore_outlined),
                        label: const Text('تصفح المتجر كزائر'),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
