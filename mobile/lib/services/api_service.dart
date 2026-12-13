import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter/foundation.dart';
import '../config/api_config.dart';

/// API service for communicating with the FastAPI backend.
class ApiService {
  static final ApiService _instance = ApiService._internal();
  factory ApiService() => _instance;

  late Dio _dio;

  static const vault = FlutterSecureStorage();

  ApiService._internal() {
    final endpoint = Uri.parse(ApiConfig.baseUrl);
    if (kReleaseMode &&
        (endpoint.scheme != 'https' ||
            endpoint.host.isEmpty ||
            endpoint.userInfo.isNotEmpty)) {
      throw StateError('Release builds require an HTTPS API_BASE_URL');
    }
    _dio = Dio(BaseOptions(
      baseUrl: ApiConfig.baseUrl,
      followRedirects: false,
      connectTimeout: ApiConfig.timeout,
      receiveTimeout: ApiConfig.timeout,
      headers: {'Content-Type': 'application/json'},
    ));

    // Add auth interceptor
    _dio.interceptors.add(InterceptorsWrapper(
      onRequest: (options, handler) async {
        try {
          final token = await vault.read(key: 'access_token');
          if (token != null && options.path != ApiConfig.login) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          handler.next(options);
        } catch (_) {
          handler.reject(DioException(requestOptions: options));
        }
      },
      onError: (error, handler) async {
        try {
          if (error.response?.statusCode == 401 &&
              error.requestOptions.headers.containsKey('Authorization') &&
              error.requestOptions.headers['Authorization'] ==
                  'Bearer ${await vault.read(key: 'access_token')}') {
            await vault.delete(key: 'access_token');
          }
        } finally {
          handler.next(error);
        }
      },
    ));
  }

  Future<void> logout() async {
    try {
      await _dio.post('/auth/logout');
    } on DioException {
      // Offline logout can only remove this device's credential.
    } finally {
      await vault.delete(key: 'access_token');
    }
  }

  // === Auth ===
  Future<Map<String, dynamic>> login(String email, String password) async {
    final response = await _dio.post(ApiConfig.login, data: {
      'email': email,
      'password': password,
    });
    await vault.write(
        key: 'access_token', value: response.data['access_token']);
    return response.data;
  }

  Future<Map<String, dynamic>> getMe() async {
    final response = await _dio.get(ApiConfig.me);
    return response.data;
  }

  // === Animals ===
  Future<List<dynamic>> getAnimals({int page = 1, int perPage = 50}) async {
    final response = await _dio.get("${ApiConfig.animals}/", queryParameters: {
      'page': page,
      'per_page': perPage,
    });
    return response.data['animals'];
  }

  Future<List<dynamic>> getAllAnimals() async {
    final animals = <dynamic>[];
    var page = 1;
    while (true) {
      final response = await _dio.get("${ApiConfig.animals}/", queryParameters: {
        'page': page,
        'per_page': 100,
      });
      final batch = response.data['animals'] as List<dynamic>;
      animals.addAll(batch);
      if (batch.isEmpty || animals.length >= (response.data['total'] as int)) {
        return animals;
      }
      page++;
    }
  }

  Future<Map<String, dynamic>> getAnimalByUid(String uid) async {
    final response =
        await _dio.get('${ApiConfig.animals}/uid/${Uri.encodeComponent(uid)}');
    return response.data;
  }

  Future<Map<String, dynamic>> getAnimalById(int id) async {
    final response = await _dio.get('${ApiConfig.animals}/$id');
    return response.data;
  }

  // === Health Records ===
  Future<List<dynamic>> getHealthRecords(int animalId) async {
    final response =
        await _dio.get('${ApiConfig.healthRecords}/animal/$animalId');
    return response.data;
  }

  Future<void> createHealthRecord(Map<String, dynamic> data) async {
    await _dio.post('${ApiConfig.healthRecords}/', data: data);
  }

  // === Treatments ===
  Future<List<dynamic>> getTreatments(int animalId) async {
    final response = await _dio.get('${ApiConfig.treatments}/animal/$animalId');
    return response.data;
  }

  // === Vaccinations ===
  Future<List<dynamic>> getVaccinations(int animalId) async {
    final response =
        await _dio.get('${ApiConfig.vaccinations}/animal/$animalId');
    return response.data;
  }

  // === Dashboard ===
  Future<Map<String, dynamic>> getDashboardStats() async {
    final response = await _dio.get(ApiConfig.dashboard);
    return response.data;
  }
}
