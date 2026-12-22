import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';

import 'store_read.dart';
import 'store_socket_io.dart'
    if (dart.library.js_interop) 'store_socket_web.dart';

// Public broadcasts only invalidate cached data. All catalog values are fetched
// from the store again, never accepted from the broadcast payload.
class StoreSignals {
  StoreSignals(this.refresh, {this.topic = 'realtime:ofra-store-updates'});
  final VoidCallback refresh;
  final String topic;
  Timer? _retry, _heartbeat, _deadline;
  VoidCallback? _close;
  int _generation = 0, _failures = 0;
  bool _connectedBefore = false;

  void dispose() {
    _generation++;
    _retry?.cancel();
    _deadline?.cancel();
    _heartbeat?.cancel();
    _close?.call();
    _close = null;
  }

  Future<void> start() async {
    final id = ++_generation;
    final uri = Uri.parse(storeReadUrl).replace(
      scheme: storeReadUrl.startsWith('https:') ? 'wss' : 'ws',
      path: '/realtime/v1/websocket',
      queryParameters: {'apikey': storeReadKey, 'vsn': '1.0.0'},
    );
    void fail(Object reason) {
      if (id != _generation) return;
      debugPrint('OFRA live updates: $reason');
      dispose();
      final delay = (3 << _failures.clamp(0, 6)).clamp(3, 120);
      _failures++;
      _retry = Timer(Duration(seconds: delay), start);
    }

    void deadline() {
      _deadline?.cancel();
      _deadline = Timer(
        const Duration(seconds: 40),
        () => fail('connection timed out'),
      );
    }

    deadline();
    try {
      final close = await connectStore(
        uri.toString(),
        (send) {
          if (id != _generation) return;
          send(
            jsonEncode({
              'topic': topic,
              'event': 'phx_join',
              'ref': '1',
              'payload': {
                'config': {
                  'broadcast': {'self': false, 'ack': false},
                  'private': false,
                },
              },
            }),
          );
          var sequence = 1;
          _heartbeat = Timer.periodic(const Duration(seconds: 20), (_) {
            if (id != _generation) return;
            try {
              send(
                jsonEncode({
                  'topic': 'phoenix',
                  'event': 'heartbeat',
                  'payload': {},
                  'ref': '${++sequence}',
                }),
              );
            } catch (error) {
              fail(error);
            }
          });
        },
        (message) {
          if (id != _generation) return;
          final frame = jsonDecode(message) as Map;
          final payload = frame['payload'];
          if (frame['event'] == 'phx_error' ||
              frame['event'] == 'phx_close' ||
              (frame['event'] == 'phx_reply' && payload['status'] != 'ok')) {
            fail('channel rejected: $payload');
            return;
          }
          deadline();
          if (frame['topic'] != topic) return;
          if (frame['event'] == 'phx_reply' && frame['ref'] == '1') {
            _failures = 0;
            // Close the gap between the initial profile fetch and subscription.
            if (_connectedBefore || topic == 'realtime:ofra-order-updates') {
              refresh();
            }
            _connectedBefore = true;
          }
          if (frame['event'] == 'broadcast' && payload['event'] == 'changed') {
            refresh();
          }
        },
        fail,
      );
      if (id == _generation) {
        _close = close;
      } else {
        close();
      }
    } catch (error) {
      fail(error);
    }
  }
}
