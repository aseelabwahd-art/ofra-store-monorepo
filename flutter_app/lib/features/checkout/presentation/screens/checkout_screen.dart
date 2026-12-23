import 'dart:async';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

import '../../../../core/constants/api_constants.dart';
import '../../../../core/sync/ofra_order_submit_service.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../products/presentation/viewmodels/products_viewmodel.dart';
import '../../data/order_model.dart';
import '../viewmodels/checkout_viewmodel.dart';
import 'payment_carousel.dart';

class CheckoutScreen extends ConsumerStatefulWidget {
  const CheckoutScreen({super.key});

  @override
  ConsumerState<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends ConsumerState<CheckoutScreen> {
  final TextEditingController _nameController = TextEditingController();
  final TextEditingController _phoneController = TextEditingController();
  final TextEditingController _addressController = TextEditingController();
  final ImagePicker _picker = ImagePicker();

  @override
  void initState() {
    super.initState();
    unawaited(
      ref.read(checkoutViewModelProvider.notifier).loadShippingSettings(),
    );
    ref.listenManual(checkoutViewModelProvider, (_, draft) {
      void sync(TextEditingController controller, String value) {
        if (controller.text != value) controller.text = value;
      }

      sync(_nameController, draft.customerName);
      sync(_phoneController, draft.phone);
      sync(_addressController, draft.addressDetails);
    }, fireImmediately: true);
  }

  @override
  void dispose() {
    _nameController.dispose();
    _phoneController.dispose();
    _addressController.dispose();
    super.dispose();
  }

  Future<void> _pickReceiptFromGallery(CheckoutViewModel vm) async {
    try {
      final XFile? picked = await _picker.pickImage(
        source: ImageSource.gallery,
      );
      if (picked == null) return;
      if (await picked.length() > OfraOrderSubmitService.maxBytes) {
        if (!mounted) return;
        vm.clearReceiptImage();
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text(OfraOrderSubmitService.invalidImage)),
        );
        return;
      }
      final bytes = await picked.readAsBytes();
      if (!mounted) return;
      vm.setReceiptImage(
        bytes: bytes,
        fileName: picked.name.isNotEmpty ? picked.name : 'receipt.jpg',
        mimeType: picked.mimeType,
      );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('تعذر فتح مكتبة الصور، يرجى المحاولة مرة أخرى.'),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final cartItems = ref.watch(cartProvider);
    final currency = ref.watch(currencyProvider);
    final checkoutState = ref.watch(checkoutViewModelProvider);
    final vm = ref.read(checkoutViewModelProvider.notifier);

    final double subtotalYer = cartItems.fold<double>(
      0,
      (sum, item) => sum + item.lineTotalYer,
    );
    final double fallbackTotalYer = subtotalYer + checkoutState.shippingYer;
    final submitted = checkoutState.submittedOrder;

    return Scaffold(
      appBar: AppBar(
        title: const Text('السلة وإتمام الطلب'),
        actions: [
          PopupMenuButton<AppCurrency>(
            tooltip: 'تغيير العملة',
            icon: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 10),
              child: Text(
                currency.symbol,
                style: const TextStyle(
                  color: AppColors.metallicGold,
                  fontWeight: FontWeight.bold,
                  fontSize: 14,
                ),
              ),
            ),
            onSelected: (c) =>
                ref.read(currencyProvider.notifier).setCurrency(c),
            itemBuilder: (context) => AppCurrency.values
                .map(
                  (c) => PopupMenuItem<AppCurrency>(
                    value: c,
                    child: Text('${c.labelAr} (${c.symbol})'),
                  ),
                )
                .toList(),
          ),
        ],
      ),
      body: submitted != null
          ? _OrderSuccessView(
              order: submitted,
              fallbackTotalYer: fallbackTotalYer,
              fallbackCurrency: currency,
              onContinueShopping: () {
                vm.resetAfterSuccess();
                Navigator.of(context).popUntil((route) => route.isFirst);
              },
            )
          : cartItems.isEmpty
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(
                      Icons.shopping_bag_outlined,
                      size: 52,
                      color: AppColors.metallicGold,
                    ),
                    const SizedBox(height: 12),
                    const Text(
                      'سلة التسوق فارغة حالياً',
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w700,
                        color: AppColors.black,
                      ),
                    ),
                    const SizedBox(height: 16),
                    SizedBox(
                      width: 200,
                      child: ElevatedButton(
                        onPressed: () => Navigator.of(context).pop(),
                        child: const Text('تصفح المنتجات'),
                      ),
                    ),
                  ],
                ),
              ),
            )
          : ListView(
              padding: const EdgeInsets.all(14),
              children: [
                const Text(
                  'المنتجات المختارة',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: AppColors.black,
                  ),
                ),
                const SizedBox(height: 8),
                ...cartItems.map(
                  (item) => Container(
                    margin: const EdgeInsets.only(bottom: 10),
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: AppColors.white,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: AppColors.borderGray),
                    ),
                    child: Row(
                      children: [
                        ClipRRect(
                          borderRadius: BorderRadius.circular(8),
                          child: SizedBox(
                            width: 62,
                            height: 62,
                            child:
                                (item.product.mainImageUrl != null &&
                                    item.product.mainImageUrl!.isNotEmpty)
                                ? CachedNetworkImage(
                                    imageUrl: item.product.mainImageUrl!,
                                    fit: BoxFit.cover,
                                  )
                                : Container(
                                    color: AppColors.offWhite,
                                    child: const Icon(
                                      Icons.spa_outlined,
                                      color: AppColors.metallicGold,
                                    ),
                                  ),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                [
                                  item.product.nameAr,
                                  ?item.product.variantName,
                                ].join(' • '),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontWeight: FontWeight.w700,
                                  fontSize: 13.5,
                                ),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                ApiConstants.formatPriceFromYer(
                                  item.lineTotalYer,
                                  currency,
                                ),
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 13,
                                  color: AppColors.black,
                                ),
                              ),
                            ],
                          ),
                        ),
                        Row(
                          children: [
                            IconButton(
                              icon: const Icon(
                                Icons.remove_circle_outline,
                                size: 20,
                              ),
                              onPressed: () => ref
                                  .read(cartProvider.notifier)
                                  .updateQuantity(
                                    item.product.cartKey,
                                    item.quantity - 1,
                                  ),
                            ),
                            Text(
                              '${item.quantity}',
                              style: const TextStyle(
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                            IconButton(
                              icon: const Icon(
                                Icons.add_circle_outline,
                                size: 20,
                              ),
                              onPressed: () => ref
                                  .read(cartProvider.notifier)
                                  .updateQuantity(
                                    item.product.cartKey,
                                    item.quantity + 1,
                                  ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                const Text(
                  'بيانات التوصيل والدفع',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: AppColors.black,
                  ),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: _nameController,
                  onChanged: vm.setCustomerName,
                  decoration: const InputDecoration(
                    labelText: 'الاسم الكامل *',
                    prefixIcon: Icon(Icons.person_outline),
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _phoneController,
                  textDirection: TextDirection.ltr,
                  keyboardType: TextInputType.phone,
                  onChanged: vm.setPhone,
                  decoration: const InputDecoration(
                    labelText: 'رقم الهاتف *',
                    hintText: '77xxxxxxx',
                    prefixIcon: Icon(Icons.phone_outlined),
                  ),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  key: ValueKey(checkoutState.governorate),
                  initialValue: checkoutState.governorate,
                  decoration: const InputDecoration(
                    labelText: 'المحافظة *',
                    prefixIcon: Icon(Icons.location_on_outlined),
                  ),
                  items: checkoutState.availableGovernorates
                      .map(
                        (row) => DropdownMenuItem<String>(
                          value: row.name,
                          child: Text(row.name),
                        ),
                      )
                      .toList(),
                  onChanged: (val) {
                    if (val != null) vm.setGovernorate(val);
                  },
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  key: ValueKey(
                    'shipping-area-${checkoutState.governorate}-${checkoutState.shippingZoneId}-${checkoutState.isOtherShippingArea}',
                  ),
                  initialValue: checkoutState.isOtherShippingArea
                      ? CheckoutState.otherShippingAreaOption
                      : checkoutState.selectedShippingArea?.id,
                  decoration: InputDecoration(
                    labelText: checkoutState.availableShippingAreas.isEmpty
                        ? 'المنطقة / المديرية / الحي (اختياري)'
                        : 'المنطقة / المديرية / الحي *',
                    prefixIcon: const Icon(Icons.map_outlined),
                  ),
                  items: [
                    ...checkoutState.availableShippingAreas.map(
                      (area) => DropdownMenuItem<String>(
                        value: area.id,
                        child: Text(
                          '${area.name} — ${ApiConstants.formatPriceFromYer(area.feeYer, currency)}',
                        ),
                      ),
                    ),
                    const DropdownMenuItem<String>(
                      value: CheckoutState.otherShippingAreaOption,
                      child: Text('أخرى'),
                    ),
                  ],
                  onChanged: vm.setShippingArea,
                ),
                if (checkoutState.isOtherShippingArea) ...[
                  const SizedBox(height: 10),
                  TextField(
                    key: ValueKey('custom-area-${checkoutState.governorate}'),
                    onChanged: vm.setCustomAreaName,
                    decoration: const InputDecoration(
                      labelText: 'اكتب اسم المنطقة *',
                      hintText: 'اسم المنطقة / المديرية / الحي',
                      prefixIcon: Icon(Icons.edit_location_alt_outlined),
                    ),
                  ),
                ],
                if (checkoutState.shippingSettingsError != null)
                  Align(
                    alignment: AlignmentDirectional.centerStart,
                    child: TextButton.icon(
                      onPressed: () => unawaited(vm.loadShippingSettings()),
                      icon: const Icon(Icons.refresh),
                      label: const Text('إعادة تحميل أسعار الشحن'),
                    ),
                  ),
                const SizedBox(height: 10),
                TextField(
                  controller: _addressController,
                  maxLines: 2,
                  onChanged: vm.setAddressDetails,
                  decoration: const InputDecoration(
                    labelText: 'تفاصيل العنوان (الحي، الشارع، أقرب معلم)',
                    prefixIcon: Icon(Icons.home_outlined),
                  ),
                ),
                const SizedBox(height: 14),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AppColors.white,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: AppColors.borderGray),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'طريقة الدفع',
                        style: TextStyle(
                          fontWeight: FontWeight.w700,
                          fontSize: 14,
                        ),
                      ),
                      Material(
                        type: MaterialType.transparency,
                        child: RadioGroup<String>(
                          groupValue: checkoutState.paymentMethod,
                          onChanged: (v) {
                            if (v == null) return;
                            if (v == 'cod' && !checkoutState.isCodAllowed) {
                              return;
                            }
                            vm.setPaymentMethod(v);
                          },
                          child: Column(
                            children: [
                              if (checkoutState.isCodAllowed)
                                RadioListTile<String>(
                                  contentPadding: EdgeInsets.zero,
                                  title: const Text(
                                    'الدفع عند الاستلام (صنعاء وأمانة العاصمة فقط)',
                                  ),
                                  value: 'cod',
                                  activeColor: AppColors.metallicGold,
                                ),
                              RadioListTile<String>(
                                contentPadding: EdgeInsets.zero,
                                title: const Text(
                                  'تحويل بنكي / محفظة إلكترونية (كريمي، جيب، حاسب)',
                                ),
                                value: 'transfer_wallet',
                                activeColor: AppColors.metallicGold,
                              ),
                            ],
                          ),
                        ),
                      ),
                      if (checkoutState.paymentMethod != 'cod') ...[
                        const PaymentCarousel(),
                        const SizedBox(height: 8),
                        const Text(
                          'صورة إيصال التحويل من مكتبة الصور *',
                          style: TextStyle(
                            fontWeight: FontWeight.w700,
                            fontSize: 13.5,
                          ),
                        ),
                        const SizedBox(height: 8),
                        if (checkoutState.receiptBytes != null) ...[
                          Stack(
                            alignment: Alignment.topLeft,
                            children: [
                              ClipRRect(
                                borderRadius: BorderRadius.circular(10),
                                child: Image.memory(
                                  checkoutState.receiptBytes!,
                                  height: 160,
                                  width: double.infinity,
                                  fit: BoxFit.cover,
                                  errorBuilder: (_, _, _) => const Center(
                                    child: Icon(Icons.image_outlined),
                                  ),
                                ),
                              ),
                              IconButton(
                                onPressed: checkoutState.isSubmitting
                                    ? null
                                    : vm.clearReceiptImage,
                                icon: const Icon(
                                  Icons.close,
                                  color: AppColors.white,
                                ),
                                style: IconButton.styleFrom(
                                  backgroundColor: AppColors.black.withValues(
                                    alpha: 0.65,
                                  ),
                                ),
                              ),
                            ],
                          ),
                          if (checkoutState.receiptFileName != null) ...[
                            const SizedBox(height: 4),
                            Text(
                              checkoutState.receiptFileName!,
                              style: TextStyle(
                                fontSize: 12,
                                color: Colors.grey.shade700,
                              ),
                            ),
                          ],
                          const SizedBox(height: 8),
                        ],
                        OutlinedButton.icon(
                          onPressed: checkoutState.isSubmitting
                              ? null
                              : () => _pickReceiptFromGallery(vm),
                          icon: const Icon(Icons.photo_library_outlined),
                          label: Text(
                            checkoutState.receiptBytes == null
                                ? 'اختيار صورة الإيصال من المعرض'
                                : 'تغيير صورة الإيصال',
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
                const SizedBox(height: 14),
                _SummaryBox(
                  subtotalYer: subtotalYer,
                  shippingYer: checkoutState.shippingYer,
                  currency: currency,
                ),
                if (checkoutState.errorMessage != null) ...[
                  const SizedBox(height: 10),
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: AppColors.errorRed.withValues(alpha: 0.1),
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: AppColors.errorRed),
                    ),
                    child: Text(
                      checkoutState.errorMessage!,
                      style: const TextStyle(
                        color: AppColors.errorRed,
                        fontWeight: FontWeight.w600,
                        fontSize: 13,
                      ),
                    ),
                  ),
                ],
                const SizedBox(height: 16),
                ElevatedButton(
                  onPressed: checkoutState.isSubmitting
                      ? null
                      : () => vm.submitOrder(),
                  child: checkoutState.isSubmitting
                      ? const SizedBox(
                          width: 22,
                          height: 22,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: AppColors.metallicGold,
                          ),
                        )
                      : const Text('تأكيد وإرسال الطلب'),
                ),
                const SizedBox(height: 20),
              ],
            ),
    );
  }
}

class _SummaryBox extends StatelessWidget {
  final double subtotalYer;
  final double shippingYer;
  final AppCurrency currency;

  const _SummaryBox({
    required this.subtotalYer,
    required this.shippingYer,
    required this.currency,
  });

  @override
  Widget build(BuildContext context) {
    final totalYer = subtotalYer + shippingYer;
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.metallicGold, width: 0.7),
      ),
      child: Column(
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text('المجموع الفرعي:'),
              Text(ApiConstants.formatPriceFromYer(subtotalYer, currency)),
            ],
          ),
          const SizedBox(height: 6),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text('رسوم الشحن:'),
              Text(ApiConstants.formatPriceFromYer(shippingYer, currency)),
            ],
          ),
          const Divider(height: 16),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                'الإجمالي النهائي:',
                style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
              ),
              Text(
                ApiConstants.formatPriceFromYer(totalYer, currency),
                style: const TextStyle(
                  fontWeight: FontWeight.w900,
                  fontSize: 15,
                  color: AppColors.black,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _OrderSuccessView extends StatelessWidget {
  final OrderResponseModel order;
  final double fallbackTotalYer;
  final AppCurrency fallbackCurrency;
  final VoidCallback onContinueShopping;

  const _OrderSuccessView({
    required this.order,
    required this.fallbackTotalYer,
    required this.fallbackCurrency,
    required this.onContinueShopping,
  });

  @override
  Widget build(BuildContext context) {
    final cur = order.currency.trim().isNotEmpty
        ? AppCurrency.fromCode(order.currency)
        : fallbackCurrency;

    final String totalText;
    if (order.displayTotal > 0) {
      totalText = '${order.displayTotal} ${cur.symbol}';
    } else if (order.totalYer > 0) {
      totalText = ApiConstants.formatPriceFromYer(order.totalYer, cur);
    } else {
      totalText = ApiConstants.formatPriceFromYer(fallbackTotalYer, cur);
    }

    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Container(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            color: AppColors.white,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: AppColors.metallicGold),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(
                Icons.check_circle_outline,
                color: AppColors.successGreen,
                size: 54,
              ),
              const SizedBox(height: 12),
              const Text(
                'تم استلام طلبك بنجاح',
                style: TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w800,
                  color: AppColors.black,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                'رقم الطلب: ${order.orderNumber}',
                style: const TextStyle(
                  fontWeight: FontWeight.w700,
                  color: AppColors.metallicGold,
                ),
              ),
              const SizedBox(height: 6),
              Text('الحالة: قيد المراجعة (${order.status})'),
              const SizedBox(height: 6),
              Text(
                'الإجمالي: $totalText',
                style: const TextStyle(fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 20),
              ElevatedButton(
                onPressed: onContinueShopping,
                child: const Text('العودة إلى المتجر'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
