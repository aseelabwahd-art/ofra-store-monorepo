import 'dart:io';

Future<void Function()> connectStore(
  String url,
  void Function(void Function(String)) opened,
  void Function(String) receive,
  void Function(Object) disconnected,
) async {
  final socket = await WebSocket.connect(url);
  socket.listen(
    (message) {
      if (message is String) receive(message);
    },
    onDone: () => disconnected('WebSocket ${socket.closeCode}'),
    onError: disconnected,
    cancelOnError: true,
  );
  opened(socket.add);
  return () {
    socket.close();
  };
}
