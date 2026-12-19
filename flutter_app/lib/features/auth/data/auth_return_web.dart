import 'dart:js_interop';

@JS('window.history.replaceState')
external void _replace(JSAny? state, String title, String url);

void cleanAuthReturn(Uri entry) {
  _replace(null, '', '${entry.path}#account');
}
