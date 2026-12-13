import 'sync_service.dart';
import '../models/user.dart';
import 'api_service.dart';

/// Authentication service — manages login state and tokens.
class AuthService {
  static final AuthService _instance = AuthService._internal();
  factory AuthService() => _instance;
  AuthService._internal();

  final ApiService _api = ApiService();
  UserModel? currentUser;

  Future<bool> isLoggedIn() async {
    return await ApiService.vault.containsKey(key: 'access_token');
  }

  Future<UserModel> login(String email, String password) async {
    await _api.login(email, password);
    final userData = await _api.getMe();
    currentUser = UserModel.fromJson(userData);
    await SyncService().init(currentUser!.id);
    return currentUser!;
  }

  Future<UserModel?> loadUser() async {
    try {
      final userData = await _api.getMe();
      currentUser = UserModel.fromJson(userData);
      await SyncService().init(currentUser!.id);
      return currentUser;
    } catch (e) {
      return null;
    }
  }

  Future<void> logout() async {
    currentUser = null;
    await SyncService().close();
    await _api.logout();
  }
}
