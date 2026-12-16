class AuthUser {
  final String? id;
  final String? phone;
  final bool isGuest;
  final String? channel;
  final DateTime? verifiedAt;

  const AuthUser({
    this.id,
    this.phone,
    this.isGuest = false,
    this.channel,
    this.verifiedAt,
  });

  factory AuthUser.guest() => const AuthUser(isGuest: true);

  Map<String, dynamic> toJson() => {
        'id': id,
        'phone': phone,
        'isGuest': isGuest,
        'channel': channel,
        'verifiedAt': verifiedAt?.toIso8601String(),
      };

  factory AuthUser.fromJson(Map<String, dynamic> json) => AuthUser(
        id: json['id']?.toString(),
        phone: json['phone']?.toString(),
        isGuest: json['isGuest'] == true,
        channel: json['channel']?.toString(),
        verifiedAt: json['verifiedAt'] != null
            ? DateTime.tryParse(json['verifiedAt'].toString())
            : null,
      );
}
