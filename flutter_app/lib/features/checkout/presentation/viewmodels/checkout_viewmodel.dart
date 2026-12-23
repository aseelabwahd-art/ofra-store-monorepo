import 'dart:async';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/constants/api_constants.dart';
import '../../../../core/sync/ofra_order_submit_service.dart';
import '../../../auth/data/account_profile.dart';
import '../../../auth/domain/models/auth_user.dart';
import '../../../auth/presentation/viewmodels/auth_viewmodel.dart';
import '../../../products/presentation/viewmodels/products_viewmodel.dart';
import '../../data/order_model.dart';
import '../../data/order_repository.dart';
import '../../data/shipping_config.dart';

import '../../../storefront/data/store_read.dart';

final orderRepositoryProvider = Provider<OrderRepository>(
  (ref) => OrderRepository(ref.watch(dioProvider)),
);

final orderSubmitServiceProvider = Provider<OfraOrderSubmitService?>((ref) {
  if (storeReadUrl.trim().isEmpty || storeReadKey.trim().isEmpty) {
    return null;
  }
  return OfraOrderSubmitService(
    supabaseUrl: storeReadUrl.trim(),
    anonKey: storeReadKey.trim(),
  );
});

class CheckoutState {
  static const otherShippingAreaOption = '__ofra_other_shipping_area__';

  final String customerName;
  final String phone;
  final String governorate;
  final String? shippingZoneId;
  final bool isOtherShippingArea;
  final String customAreaName;
  final List<ShippingGovernorate> shippingGovernorates;
  final bool shippingSettingsLoaded;
  final String? shippingSettingsError;
  final String addressDetails;
  final String paymentMethod;
  final String receiptUrl;
  final Uint8List? receiptBytes;
  final String? receiptFileName;
  final bool isSubmitting;
  final String? errorMessage;
  final OrderResponseModel? submittedOrder;

  const CheckoutState({
    this.customerName = '',
    this.phone = '',
    this.governorate = 'أمانة العاصمة',
    this.shippingZoneId,
    this.isOtherShippingArea = false,
    this.customAreaName = '',
    this.shippingGovernorates = const [],
    this.shippingSettingsLoaded = false,
    this.shippingSettingsError,
    this.addressDetails = '',
    this.paymentMethod = 'cod',
    this.receiptUrl = '',
    this.receiptBytes,
    this.receiptFileName,
    this.isSubmitting = false,
    this.errorMessage,
    this.submittedOrder,
  });

  bool get isCodAllowed => ApiConstants.isSanaaOrCapital(governorate);

  List<ShippingGovernorate> get availableGovernorates => shippingSettingsLoaded
      ? shippingGovernorates.where((row) => row.isActive).toList()
      : ApiConstants.governorates
            .map(
              (name) => ShippingGovernorate(
                name: name,
                feeYer: ApiConstants.isSanaaOrCapital(name)
                    ? ApiConstants.sanaaShippingYer
                    : ApiConstants.governoratesShippingYer,
              ),
            )
            .toList();

  ShippingGovernorate? get selectedShippingGovernorate {
    for (final option in availableGovernorates) {
      if (option.name == governorate) return option;
    }
    return null;
  }

  List<ShippingArea> get availableShippingAreas =>
      selectedShippingGovernorate?.areas
          .where((area) => area.isActive)
          .toList() ??
      const [];

  ShippingArea? get selectedShippingArea {
    for (final area in availableShippingAreas) {
      if (area.id == shippingZoneId) return area;
    }
    return null;
  }

  double get shippingYer =>
      (isOtherShippingArea ? null : selectedShippingArea?.feeYer) ??
      selectedShippingGovernorate?.feeYer ??
      (isCodAllowed
          ? ApiConstants.sanaaShippingYer
          : ApiConstants.governoratesShippingYer);

  bool get hasReceipt =>
      (receiptBytes != null && receiptBytes!.isNotEmpty) ||
      receiptUrl.trim().isNotEmpty;

  CheckoutState copyWith({
    String? customerName,
    String? phone,
    String? governorate,
    String? shippingZoneId,
    bool? isOtherShippingArea,
    String? customAreaName,
    List<ShippingGovernorate>? shippingGovernorates,
    bool? shippingSettingsLoaded,
    String? shippingSettingsError,
    String? addressDetails,
    String? paymentMethod,
    String? receiptUrl,
    Uint8List? receiptBytes,
    String? receiptFileName,
    bool clearReceipt = false,
    bool? isSubmitting,
    String? errorMessage,
    OrderResponseModel? submittedOrder,
    bool clearError = false,
    bool clearSubmitted = false,
    bool clearShippingArea = false,
    bool clearCustomArea = false,
    bool clearShippingSettingsError = false,
  }) {
    return CheckoutState(
      customerName: customerName ?? this.customerName,
      phone: phone ?? this.phone,
      governorate: governorate ?? this.governorate,
      shippingZoneId: clearShippingArea
          ? null
          : (shippingZoneId ?? this.shippingZoneId),
      isOtherShippingArea:
          isOtherShippingArea ??
          (clearShippingArea ? false : this.isOtherShippingArea),
      customAreaName: clearCustomArea
          ? ''
          : (customAreaName ?? this.customAreaName),
      shippingGovernorates: shippingGovernorates ?? this.shippingGovernorates,
      shippingSettingsLoaded:
          shippingSettingsLoaded ?? this.shippingSettingsLoaded,
      shippingSettingsError: clearShippingSettingsError
          ? null
          : (shippingSettingsError ?? this.shippingSettingsError),
      addressDetails: addressDetails ?? this.addressDetails,
      paymentMethod: paymentMethod ?? this.paymentMethod,
      receiptUrl: clearReceipt ? '' : (receiptUrl ?? this.receiptUrl),
      receiptBytes: clearReceipt ? null : (receiptBytes ?? this.receiptBytes),
      receiptFileName: clearReceipt
          ? null
          : (receiptFileName ?? this.receiptFileName),
      isSubmitting: isSubmitting ?? this.isSubmitting,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
      submittedOrder: clearSubmitted
          ? null
          : (submittedOrder ?? this.submittedOrder),
    );
  }
}

class CheckoutViewModel extends Notifier<CheckoutState> {
  OrderRepository get _repository => ref.read(orderRepositoryProvider);

  final _edited = <String>{};
  int _revision = 0;
  Future<void>? _shippingLoad;

  CheckoutState _prefill(CheckoutState draft, AuthUser? user) {
    final revision = ++_revision;
    if (user == null || user.isGuest) return draft;
    final verified = user.phone?.trim() ?? '';
    if (verified.isNotEmpty || user.id != null) {
      unawaited(_loadAddress(revision));
    }
    return draft.copyWith(
      customerName: _edited.contains('name') ? null : user.name?.trim(),
      phone: _edited.contains('phone')
          ? null
          : verified.isNotEmpty
          ? verified
          : user.contactPhone?.trim(),
    );
  }

  Future<void> _loadAddress(int revision) async {
    final Map<String, dynamic> profile;
    try {
      profile = await loadAccount(
        ref.read(dioProvider),
        ref.read(authRepositoryProvider),
      );
    } catch (_) {
      // The customer can still enter delivery details manually.
      return;
    }
    if (!ref.mounted ||
        revision != _revision ||
        state.isSubmitting ||
        state.submittedOrder != null) {
      return;
    }
    if (!_edited.contains('name') &&
        state.customerName.isEmpty &&
        profile['full_name'] is String) {
      state = state.copyWith(customerName: profile['full_name'].trim());
    }
    final rows = profile['addresses'];
    if (rows is! List) return;
    final addresses = rows.whereType<Map>();
    final address =
        addresses.where((a) => a['is_default'] == true).firstOrNull ??
        addresses.firstOrNull;
    if (address == null ||
        _edited.contains('address') ||
        _edited.contains('governorate')) {
      return;
    }
    final gov = address['governorate']?.toString().trim();
    if (gov != null &&
        gov.isNotEmpty &&
        !ApiConstants.governorates.contains(gov)) {
      return;
    }
    final full = address['full_address']?.toString().trim() ?? '';
    final details = full.isNotEmpty
        ? full
        : [address['city'], address['street']]
              .whereType<String>()
              .where((part) => part.trim().isNotEmpty)
              .join('، ');
    state = state.copyWith(addressDetails: details);
    if (gov != null && gov.isNotEmpty && gov != state.governorate) {
      _applyGovernorate(gov);
    }
  }

  @override
  CheckoutState build() {
    ref.watch(orderRepositoryProvider);
    _edited.clear();
    final userProvider = authViewModelProvider.select((auth) => auth.user);
    ref.listen(userProvider, (old, user) {
      final switched =
          old != null &&
          !old.isGuest &&
          (user == null ||
              user.isGuest ||
              (old.id ?? old.email ?? old.phone) !=
                  (user.id ?? user.email ?? user.phone));
      if (switched) _edited.clear();
      state = _prefill(switched ? const CheckoutState() : state, user);
    });
    return _prefill(const CheckoutState(), ref.read(userProvider));
  }

  void setCustomerName(String v) {
    _edited.add('name');
    state = state.copyWith(customerName: v, clearError: true);
  }

  void setPhone(String v) {
    _edited.add('phone');
    state = state.copyWith(phone: v, clearError: true);
  }

  void setAddressDetails(String v) {
    _edited.add('address');
    state = state.copyWith(addressDetails: v, clearError: true);
  }

  void setReceiptImage({
    required Uint8List bytes,
    required String fileName,
    String? mimeType,
  }) {
    final extension = OfraOrderSubmitService.receiptExtension(
      bytes,
      fileName: fileName,
      mimeType: mimeType,
    );
    if (extension == null) {
      state = state.copyWith(
        clearReceipt: true,
        errorMessage: OfraOrderSubmitService.invalidImage,
      );
      return;
    }
    final dot = fileName.lastIndexOf('.');
    final normalizedName = dot > 0
        ? '${fileName.substring(0, dot)}.$extension'
        : '$fileName.$extension';
    state = state.copyWith(
      receiptBytes: bytes,
      receiptFileName: normalizedName,
      receiptUrl: '',
      clearError: true,
    );
  }

  void clearReceiptImage() {
    state = state.copyWith(clearReceipt: true, clearError: true);
  }

  void setGovernorate(String gov) {
    _edited.add('governorate');
    _applyGovernorate(gov);
  }

  Future<void> loadShippingSettings() {
    return _shippingLoad ??= _loadShippingSettings();
  }

  Future<void> _loadShippingSettings() async {
    try {
      final options = await _repository.loadShippingSettings();
      if (!ref.mounted) return;
      final current = state.governorate;
      final stillAvailable = options.any(
        (option) => option.name == current && option.isActive,
      );
      final activeOptions = options.where((option) => option.isActive).toList();
      if (activeOptions.isEmpty) {
        throw StateError('No active shipping governorates');
      }
      final nextGovernorate = stillAvailable
          ? current
          : activeOptions.first.name;
      final codAllowed = ApiConstants.isSanaaOrCapital(nextGovernorate);
      state = state.copyWith(
        shippingGovernorates: options,
        shippingSettingsLoaded: true,
        governorate: nextGovernorate,
        paymentMethod: codAllowed ? state.paymentMethod : 'transfer_wallet',
        clearShippingArea: true,
        clearCustomArea: true,
        clearShippingSettingsError: true,
        clearError: true,
      );
    } catch (error) {
      if (!ref.mounted) return;
      state = state.copyWith(
        shippingSettingsError: error is DioException
            ? orderError(
                error.response?.data,
                error.response?.statusCode,
                noResponse: error.response == null,
                timeout:
                    error.type == DioExceptionType.connectionTimeout ||
                    error.type == DioExceptionType.sendTimeout ||
                    error.type == DioExceptionType.receiveTimeout,
              )
            : 'تعذر تحميل أسعار الشحن. تحقق من الاتصال ثم أعد المحاولة.',
      );
    } finally {
      _shippingLoad = null;
    }
  }

  void setShippingArea(String? zoneId) {
    if (zoneId == null) {
      state = state.copyWith(
        clearShippingArea: true,
        clearCustomArea: true,
        clearError: true,
      );
      return;
    }
    if (zoneId == CheckoutState.otherShippingAreaOption) {
      state = state.copyWith(
        clearShippingArea: true,
        isOtherShippingArea: true,
        clearCustomArea: true,
        clearError: true,
      );
      return;
    }
    final match = state.availableShippingAreas.where(
      (area) => area.id == zoneId,
    );
    if (match.isEmpty) {
      state = state.copyWith(errorMessage: 'اختر منطقة مفعّلة تابعة للمحافظة.');
      return;
    }
    state = state.copyWith(
      shippingZoneId: zoneId,
      isOtherShippingArea: false,
      clearCustomArea: true,
      clearError: true,
    );
  }

  void setCustomAreaName(String name) {
    state = state.copyWith(customAreaName: name, clearError: true);
  }

  void _applyGovernorate(String gov) {
    final codAllowed = ApiConstants.isSanaaOrCapital(gov);
    final nextPayment = codAllowed ? state.paymentMethod : 'transfer_wallet';
    final changed = gov != state.governorate;
    state = state.copyWith(
      governorate: gov,
      paymentMethod: nextPayment,
      clearShippingArea: changed,
      clearCustomArea: changed,
      errorMessage: (!codAllowed && state.paymentMethod == 'cod')
          ? 'تم تحويل طريقة الدفع إلى التحويل/المحفظة لأن الدفع عند الاستلام متاح فقط في صنعاء وأمانة العاصمة.'
          : null,
      clearError: codAllowed || state.paymentMethod != 'cod',
    );
  }

  void setPaymentMethod(String method) {
    if (method != 'cod' && method != 'transfer_wallet') {
      state = state.copyWith(errorMessage: 'اختر طريقة دفع صالحة.');
      return;
    }
    if (method == 'cod' && !state.isCodAllowed) {
      state = state.copyWith(
        paymentMethod: 'transfer_wallet',
        errorMessage: 'الدفع عند الاستلام متاح فقط داخل صنعاء وأمانة العاصمة.',
      );
      return;
    }
    state = state.copyWith(paymentMethod: method, clearError: true);
  }

  String _extension(String name) =>
      name.contains('.') ? name.split('.').last.toLowerCase() : '';

  Future<bool> submitOrder() async {
    if (state.isSubmitting) return false;
    final cartItems = ref.read(cartProvider);
    final currency = ref.read(currencyProvider);

    if (cartItems.isEmpty) {
      state = state.copyWith(errorMessage: 'السلة فارغة، أضف منتجات أولاً.');
      return false;
    }

    if (state.customerName.trim().isEmpty) {
      state = state.copyWith(errorMessage: 'يرجى إدخال الاسم الكامل.');
      return false;
    }

    if (state.customerName.trim().runes.length > 150) {
      state = state.copyWith(
        errorMessage: 'يجب ألا يتجاوز الاسم الكامل 150 حرفاً.',
      );
      return false;
    }

    if (!RegExp(r'^[+]?[0-9]{7,15}$').hasMatch(state.phone.trim())) {
      state = state.copyWith(errorMessage: 'يرجى إدخال رقم هاتف صحيح.');
      return false;
    }

    if (!ApiConstants.governorates.contains(state.governorate.trim())) {
      state = state.copyWith(errorMessage: 'اختر محافظة صحيحة من القائمة.');
      return false;
    }
    if (state.shippingSettingsError != null) {
      state = state.copyWith(
        errorMessage:
            'تعذر التحقق من أسعار الشحن. أعد تحميل الإعدادات قبل إرسال الطلب.',
      );
      return false;
    }
    if (state.shippingSettingsLoaded &&
        state.selectedShippingGovernorate == null) {
      state = state.copyWith(
        errorMessage: 'المحافظة المختارة غير متاحة للشحن.',
      );
      return false;
    }
    if (state.availableShippingAreas.isNotEmpty &&
        !state.isOtherShippingArea &&
        state.selectedShippingArea == null) {
      state = state.copyWith(
        errorMessage: 'اختر منطقة مسجّلة أو «أخرى» لإتمام الطلب.',
      );
      return false;
    }
    if (state.isOtherShippingArea && state.customAreaName.trim().isEmpty) {
      state = state.copyWith(errorMessage: 'اكتب اسم المنطقة في حقل «أخرى».');
      return false;
    }

    if (state.addressDetails.trim().isEmpty) {
      state = state.copyWith(errorMessage: 'أدخل عنوان التوصيل.');
      return false;
    }
    if (state.addressDetails.trim().runes.length > 1000) {
      state = state.copyWith(
        errorMessage: 'يجب ألا يتجاوز عنوان التوصيل 1000 حرف.',
      );
      return false;
    }
    if (state.paymentMethod == 'cod' && !state.isCodAllowed) {
      state = state.copyWith(
        errorMessage: 'الدفع عند الاستلام متاح فقط في صنعاء وأمانة العاصمة.',
      );
      return false;
    }

    if (state.paymentMethod != 'cod' && !state.hasReceipt) {
      state = state.copyWith(
        errorMessage:
            'يرجى اختيار صورة إيصال التحويل أو المحفظة من جهازك لإتمام الطلب.',
      );
      return false;
    }

    state = state.copyWith(
      isSubmitting: true,
      clearError: true,
      clearSubmitted: true,
    );

    var orderSubmissionStarted = false;
    try {
      final draft = state;
      final customer = ref.read(authViewModelProvider).user;
      String? uploadedReceiptUrl;
      if (draft.paymentMethod != 'cod') {
        uploadedReceiptUrl = draft.receiptUrl.trim();
        if (uploadedReceiptUrl.isEmpty) {
          final uploader = ref.read(orderSubmitServiceProvider);
          if (uploader == null) {
            state = state.copyWith(
              errorMessage:
                  'خدمة رفع الإيصال غير مهيأة. أعد تحميل المتجر وحاول مجدداً.',
            );
            return false;
          }
          final ext = _extension(draft.receiptFileName ?? '');
          try {
            uploadedReceiptUrl = await uploader.uploadReceiptBytes(
              bytes: draft.receiptBytes!,
              fileExtension: ext,
              mimeType: OfraOrderSubmitService.receiptMime(
                draft.receiptBytes!,
                ext,
              )!,
            );
          } on FormatException catch (error) {
            state = state.copyWith(errorMessage: error.message.toString());
            return false;
          } on Exception {
            state = state.copyWith(
              errorMessage: 'تعذر رفع الإيصال. تحقق من الاتصال وحاول مجدداً.',
            );
            return false;
          }
          if (!uploader.isReceiptReference(uploadedReceiptUrl)) {
            state = state.copyWith(
              errorMessage: 'تعذّر رفع صورة الإيصال. لم يُرسل الطلب، يرجى إعادة المحاولة.',
            );
            return false;
          }
          if (state.receiptBytes != draft.receiptBytes ||
              state.paymentMethod != draft.paymentMethod) {
            state = state.copyWith(
              errorMessage: 'تغيّرت بيانات الدفع، راجعها وأعد التأكيد.',
            );
            return false;
          }
          state = state.copyWith(receiptUrl: uploadedReceiptUrl);
        }
      }

      if (!ref.mounted || !state.isSubmitting) return false;
      final token = customer != null && !customer.isGuest
          ? await ref.read(authRepositoryProvider).accountToken()
          : null;
      if (!ref.mounted || !state.isSubmitting) return false;
      final ticket = token == null
          ? null
          : await checkoutTicket(ref.read(dioProvider), token);
      if (!ref.mounted || !state.isSubmitting) return false;
      if (ref.read(authViewModelProvider).user?.id != customer?.id) {
        throw const OrderFailure(
          'تغيّر الحساب. راجع بيانات الطلب وأعد المحاولة.',
        );
      }
      final req = CreateOrderRequest(
        accountTicket: ticket,
        customerEmail: customer?.isGuest == false ? customer?.email : null,
        customerName: draft.customerName,
        phone: draft.phone,
        governorate: draft.governorate,
        shippingZoneId: draft.selectedShippingArea?.id,
        shippingZoneName: draft.selectedShippingArea?.name,
        customAreaName: draft.isOtherShippingArea ? draft.customAreaName : null,
        addressDetails: draft.addressDetails,
        currency: currency.code,
        paymentMethod: draft.paymentMethod,
        receiptUrl: uploadedReceiptUrl,
        shippingYer: draft.shippingYer,
        items: cartItems
            .map(
              (c) => OrderItemInput(
                productId: c.product.id,
                variantId: c.product.variantId,
                variantName: c.product.variantName,
                nameAr: c.product.nameAr,
                quantity: c.quantity,
                unitPriceYer: c.product.effectivePrice,
              ),
            )
            .toList(),
      );

      orderSubmissionStarted = true;
      final created = await _repository
          .createOrder(req, accessToken: token)
          .timeout(const Duration(seconds: 45));
      if (!ref.mounted || !state.isSubmitting) return false;
      ref.read(cartProvider.notifier).clear();
      state = state.copyWith(submittedOrder: created);
      return true;
    } on DioException catch (e) {
      if (!ref.mounted || !state.isSubmitting) return false;
      state = state.copyWith(
        errorMessage: orderError(
          e.response?.data,
          e.response?.statusCode,
          noResponse: orderSubmissionStarted && e.response == null,
          timeout:
              e.type == DioExceptionType.connectionTimeout ||
              e.type == DioExceptionType.sendTimeout ||
              e.type == DioExceptionType.receiveTimeout,
        ),
      );
      return false;
    } on TimeoutException {
      if (!ref.mounted) return false;
      state = state.copyWith(
        errorMessage: orderError(null, null, timeout: true),
      );
      return false;
    } catch (e) {
      if (!ref.mounted || !state.isSubmitting) return false;
      state = state.copyWith(
        errorMessage: e is OrderFailure
            ? e.message
            : 'تعذر تأكيد الطلب، تحقق من حالة الطلب قبل إعادة المحاولة.',
      );
      return false;
    } finally {
      if (ref.mounted) {
        state = state.copyWith(isSubmitting: false);
      }
    }
  }

  void resetAfterSuccess() {
    _edited.clear();
    state = _prefill(
      const CheckoutState(),
      ref.read(authViewModelProvider).user,
    );
  }
}

final checkoutViewModelProvider =
    NotifierProvider<CheckoutViewModel, CheckoutState>(CheckoutViewModel.new);
