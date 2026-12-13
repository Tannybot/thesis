import 'package:hive_flutter/hive_flutter.dart';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'dart:convert';
import 'api_service.dart';
import '../config/api_config.dart';

/// Sync service — handles offline data and syncs when online.
class SyncService {
  static final SyncService _instance = SyncService._internal();
  factory SyncService() => _instance;
  SyncService._internal();

  final ApiService _api = ApiService();
  late Box _pendingBox;

  Future<void> init(int userId) async {
    // Older queues had no owner. Preserve them for manual reconciliation.
    final name =
        'pending_records_${base64Url.encode(utf8.encode(ApiConfig.baseUrl))}_$userId';
    var key = await ApiService.vault.read(key: name);
    if (key == null) {
      if (await Hive.boxExists(name)) {
        throw StateError('Offline queue key unavailable');
      }
      key = base64UrlEncode(Hive.generateSecureKey());
      await ApiService.vault.write(key: name, value: key);
    }
    _pendingBox = await Hive.openBox(name,
        encryptionCipher: HiveAesCipher(base64Url.decode(key)));
  }

  Future<void> close() => _pendingBox.close();

  /// Save a record locally for later sync
  Future<void> saveForSync(String type, Map<String, dynamic> data) async {
    if (type != 'health_record') {
      throw UnsupportedError('Unsupported offline record type: $type');
    }
    await _pendingBox.add({
      'type': type,
      'data': data,
      'timestamp': DateTime.now().toIso8601String(),
      'synced': false,
    });
  }

  /// Get count of pending (un-synced) records
  int get pendingCount {
    return _pendingBox.values.where((v) => v['synced'] == false).length;
  }

  /// Attempt to sync all pending records
  Future<int> syncAll() async {
    // Check connectivity
    final connectivity = await Connectivity().checkConnectivity();
    if (connectivity.contains(ConnectivityResult.none)) {
      return 0;
    }

    final box = _pendingBox;
    int syncedCount = 0;

    for (final key in box.keys.toList()) {
      if (!box.isOpen || box != _pendingBox) break;
      final record = _pendingBox.get(key);
      if (record == null || record['synced'] == true) continue;

      try {
        final type = record['type'] as String;
        final data = Map<String, dynamic>.from(record['data']);

        switch (type) {
          case 'health_record':
            await _api.createHealthRecord(data);
            break;
          default:
            throw UnsupportedError('Unsupported offline record type: $type');
        }

        // Mark as synced
        record['synced'] = true;
        await box.put(key, record);
        syncedCount++;
      } catch (_) {
        // Leave unsent records in the encrypted queue for retry.
      }
    }

    return syncedCount;
  }

  /// Clear all synced records
  Future<void> cleanSynced() async {
    final keysToDelete = <dynamic>[];
    for (final key in _pendingBox.keys) {
      final record = _pendingBox.get(key);
      if (record != null && record['synced'] == true) {
        keysToDelete.add(key);
      }
    }
    await _pendingBox.deleteAll(keysToDelete);
  }
}
