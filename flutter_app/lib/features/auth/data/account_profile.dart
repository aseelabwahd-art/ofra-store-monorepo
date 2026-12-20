import 'package:dio/dio.dart';

import '../../storefront/data/store_read.dart';
import '../domain/repositories/auth_repository.dart';

Future<Map<String, dynamic>> loadAccount(
  Dio dio,
  AuthRepository repository,
) async {
  final token = await repository.accountToken();
  final response = await dio.post(
    '$storeReadUrl/rest/v1/rpc/ofra_my_account',
    data: const {},
    options: Options(
      headers: {'apikey': storeReadKey, 'Authorization': 'Bearer $token'},
    ),
  );
  final data = Map<String, dynamic>.from(response.data as Map);
  if (data['ok'] != true) {
    throw StateError(data['error'] ?? 'تعذّر تحميل الحساب');
  }
  return data;
}
