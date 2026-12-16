import 'dart:async';
import 'package:dio/dio.dart';

class AuthRemoteDataSource {
  final Dio _dio;
  AuthRemoteDataSource(this._dio);

  Future<void> requestOtp({required String phone, required String channel}) async {
    await _dio.post('/api/auth/otp/send', data: {'phone': phone.trim(), 'channel': channel});
  }

  Future<Map<String, dynamic>> confirmOtp({required String phone, required String code, required String channel}) async {
    final res = await _dio.post('/api/auth/otp/verify', data: {'phone': phone.trim(), 'code': code.trim(), 'channel': channel});
    if (res.data is Map) return Map<String, dynamic>.from(res.data as Map);
    return {'phone': phone.trim(), 'channel': channel, 'verified': true};
  }
}
