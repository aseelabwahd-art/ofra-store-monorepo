import 'dart:js_interop';

@JS('WebSocket')
extension type _Socket._(JSObject _) implements JSObject {
  external _Socket(String url);
  external set onopen(JSFunction callback);
  external set onmessage(JSFunction callback);
  external set onclose(JSFunction callback);
  external void send(String data);
  external void close();
}

extension type _Message._(JSObject _) implements JSObject {
  external String get data;
}
extension type _Close._(JSObject _) implements JSObject {
  external int get code;
}

Future<void Function()> connectStore(
  String url,
  void Function(void Function(String)) opened,
  void Function(String) receive,
  void Function(Object) disconnected,
) async {
  final socket = _Socket(url);
  socket.onopen = (() {
    opened((text) => socket.send(text));
  }).toJS;
  socket.onmessage = ((_Message event) {
    receive(event.data);
  }).toJS;
  socket.onclose = ((_Close event) {
    disconnected('WebSocket ${event.code}');
  }).toJS;
  return () => socket.close();
}
