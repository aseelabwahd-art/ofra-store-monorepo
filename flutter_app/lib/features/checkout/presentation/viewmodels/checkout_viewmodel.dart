import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/constants/api_constants.dart';
import '../../../products/presentation/viewmodels/products_viewmodel.dart';
import '../../data/order_model.dart';
import '../../data/order_repository.dart';

final orderRepositoryProvider = Provider<OrderRepository>(
  (ref) => OrderRepository(ref.watch(dioProvider)),
);

class CheckoutState {
  final String customerName;
  final String phone;
  final String governorate;
  final String addressDetails;
  final String paymentMethod; // 'cod' | 'transfer_wallet'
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

  double get shippingYer => isCodAllowed
      ? ApiConstants.sanaaShippingYer
      : ApiConstants.governoratesShippingYer;

  bool get hasReceipt =>
      (receiptBytes != null && receiptBytes!.isNotEmpty) ||
      receiptUrl.trim().isNotEmpty;

  CheckoutState copyWith({
    String? customerName,
    String? phone,
    String? governorate,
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
  }) {
    return CheckoutState(
      customerName: customerName ?? this.customerName,
      phone: phone ?? this.phone,
      governorate: governorate ?? this.governorate,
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
  late final OrderRepository _repository;

  @override
  CheckoutState build() {
    _repository = ref.watch(orderRepositoryProvider);
    return const CheckoutState();
  }

  void setCustomerName(String v) =>
      state = state.copyWith(customerName: v, clearError: true);

  void setPhone(String v) => state = state.copyWith(phone: v, clearError: true);

  void setAddressDetails(String v) =>
      state = state.copyWith(addressDetails: v, clearError: true);

  void setReceiptImage({required Uint8List bytes, required String fileName}) {
    final lower = fileName.toLowerCase();
    final mime = lower.endsWith('.png')
        ? 'image/png'
        : lower.endsWith('.webp')
        ? 'image/webp'
        : 'image/jpeg';
    final dataUri = 'data:$mime;base64,${base64Encode(bytes)}';

    state = state.copyWith(
      receiptBytes: bytes,
      receiptFileName: fileName,
      receiptUrl: dataUri,
      clearError: true,
    );
  }

  void clearReceiptImage() {
    state = state.copyWith(clearReceipt: true, clearError: true);
  }

  void setGovernorate(String gov) {
    final codAllowed = ApiConstants.isSanaaOrCapital(gov);
    final nextPayment = (!codAllowed && state.paymentMethod == 'cod')
        ? 'transfer_wallet'
        : state.paymentMethod;
    state = state.copyWith(
      governorate: gov,
      paymentMethod: nextPayment,
      clearError: true,
    );
  }

  void setPaymentMethod(String method) {
    if (method == 'cod' && !state.isCodAllowed) {
      state = state.copyWith(
        paymentMethod: 'transfer_wallet',
        errorMessage: 'الدفع عند الاستلام متاح فقط داخل صنعاء وأمانة العاصمة.',
      );
      return;
    }
    state = state.copyWith(paymentMethod: method, clearError: true);
  }

  Future<bool> submitOrder() async {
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

    if (state.phone.trim().length < 6) {
      state = state.copyWith(errorMessage: 'يرجى إدخال رقم هاتف صحيح.');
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

    try {
      final req = CreateOrderRequest(
        customerName: state.customerName,
        phone: state.phone,
        governorate: state.governorate,
        addressDetails: state.addressDetails,
        currency: currency.code,
        paymentMethod: state.paymentMethod,
        receiptUrl: state.receiptUrl.trim().isEmpty
            ? null
            : state.receiptUrl.trim(),
        items: cartItems
            .map(
              (c) => OrderItemInput(
                productId: c.product.id,
                nameAr: c.product.nameAr,
                quantity: c.quantity,
                unitPriceYer: c.product.effectivePrice,
              ),
            )
            .toList(),
      );

      final created = await _repository.createOrder(req);
      ref.read(cartProvider.notifier).clear();
      state = state.copyWith(isSubmitting: false, submittedOrder: created);
      return true;
    } on DioException catch (e) {
      state = state.copyWith(
        isSubmitting: false,
        errorMessage: e.message ?? 'تعذر إرسال الطلب، يرجى المحاولة مرة أخرى.',
      );
      return false;
    } catch (e) {
      state = state.copyWith(
        isSubmitting: false,
        errorMessage: e.toString().replaceFirst('Exception: ', ''),
      );
      return false;
    }
  }

  void resetAfterSuccess() {
    state = CheckoutState(governorate: state.governorate);
  }
}

final checkoutViewModelProvider =
    NotifierProvider<CheckoutViewModel, CheckoutState>(CheckoutViewModel.new);
