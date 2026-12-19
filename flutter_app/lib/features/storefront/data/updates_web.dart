import 'dart:js_interop';

@JS('window.addEventListener')
external void _add(String type, JSFunction listener);
@JS('window.removeEventListener')
external void _remove(String type, JSFunction listener);

void Function() watchStore(void Function() refresh) {
  final listener = refresh.toJS;
  _add('ofra-refresh', listener);
  return () => _remove('ofra-refresh', listener);
}
