import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../viewmodels/auth_viewmodel.dart';

class PhoneOtpScreen extends ConsumerStatefulWidget {
  final VoidCallback? onAuthenticatedOrGuest;

  const PhoneOtpScreen({super.key, this.onAuthenticatedOrGuest});

  @override
  ConsumerState<PhoneOtpScreen> createState() => _PhoneOtpScreenState();
}

class _PhoneOtpScreenState extends ConsumerState<PhoneOtpScreen> {
  final _phoneController = TextEditingController();
  final _otpController = TextEditingController();

  @override
  void dispose() {
    _phoneController.dispose();
    _otpController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(authViewModelProvider);
    final vm = ref.read(authViewModelProvider.notifier);

    ref.listen<AuthState>(authViewModelProvider, (prev, next) {
      if (next.step == AuthStep.authenticated || next.step == AuthStep.guest) {
        widget.onAuthenticatedOrGuest?.call();
      }
    });

    final showOtpInput =
        state.step == AuthStep.otpSent ||
        state.step == AuthStep.verifyingOtp ||
        (state.step == AuthStep.error && state.resendSeconds > 0);

    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        appBar: AppBar(title: const Text('تسجيل الدخول السريع')),
        body: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'أدخل رقم هاتفك واختر قناة استلام رمز التحقق (OTP)',
                style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: 14),
              SegmentedButton<String>(
                segments: const [
                  ButtonSegment(
                    value: 'whatsapp',
                    label: Text('واتساب'),
                    icon: Icon(Icons.chat),
                  ),
                  ButtonSegment(
                    value: 'sms',
                    label: Text('رسالة SMS'),
                    icon: Icon(Icons.sms),
                  ),
                ],
                selected: {state.channel},
                onSelectionChanged: (val) => vm.setChannel(val.first),
              ),
              const SizedBox(height: 16),
              TextField(
                controller: _phoneController,
                keyboardType: TextInputType.phone,
                decoration: const InputDecoration(
                  labelText: 'رقم الهاتف',
                  hintText: '77xxxxxxx أو +96777xxxxxxx',
                  prefixIcon: Icon(Icons.phone_android),
                ),
              ),
              const SizedBox(height: 12),
              ElevatedButton(
                onPressed:
                    state.step == AuthStep.sendingOtp || state.resendSeconds > 0
                    ? null
                    : () => vm.sendOtp(_phoneController.text),
                child: Text(
                  state.step == AuthStep.sendingOtp
                      ? 'جاري الإرسال...'
                      : state.resendSeconds > 0
                      ? 'إعادة الإرسال خلال ${state.resendSeconds} ثانية'
                      : 'إرسال رمز التحقق',
                ),
              ),
              if (showOtpInput) ...[
                const SizedBox(height: 20),
                TextField(
                  controller: _otpController,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                    labelText: 'رمز التحقق (OTP)',
                    hintText: 'أدخل الرمز المرسل',
                    prefixIcon: Icon(Icons.lock_clock),
                  ),
                ),
                const SizedBox(height: 12),
                ElevatedButton(
                  onPressed: state.step == AuthStep.verifyingOtp
                      ? null
                      : () => vm.verifyOtp(_otpController.text),
                  child: Text(
                    state.step == AuthStep.verifyingOtp
                        ? 'جاري التحقق...'
                        : 'تأكيد الدخول',
                  ),
                ),
              ],
              if (state.errorMessage != null) ...[
                const SizedBox(height: 14),
                Text(
                  state.errorMessage!,
                  style: TextStyle(
                    color: Theme.of(context).colorScheme.error,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
              const SizedBox(height: 24),
              OutlinedButton.icon(
                onPressed: () => vm.continueAsGuest(),
                icon: const Icon(Icons.explore_outlined),
                label: const Text('تصفح المتجر كزائر'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
