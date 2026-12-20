import 'dart:js_interop';

@JS('window.addEventListener')
external void _add(String type, JSFunction listener);
@JS('window.removeEventListener')
external void _remove(String type, JSFunction listener);

void Function() watchStore(void Function() refresh, void Function() resume) {
  var active = true;
  final listener = ((JSAny? _) {
    if (active) refresh();
  }).toJS;
  _add('ofra-refresh', listener);
  final resumed = ((JSAny? _) {
    if (active) resume();
  }).toJS;
  _add('ofra-resume', resumed);
  return () {
    if (!active) return;
    active = false;
    _remove('ofra-refresh', listener);
    _remove('ofra-resume', resumed);
  };
}
