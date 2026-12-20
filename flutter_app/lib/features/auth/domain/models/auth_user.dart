class AuthUser {
  final String? id;
  // Profile data is not a verified OTP identity.
  final String? name, contactPhone;
  final String? phone;
  final String? email;
  final bool isGuest;
  final String? channel;
  final DateTime? verifiedAt;

  const AuthUser({
    this.id,
    this.name,
    this.contactPhone,
    this.phone,
    this.email,
    this.isGuest = false,
    this.channel,
    this.verifiedAt,
  });

  factory AuthUser.guest() => const AuthUser(isGuest: true);

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'contactPhone': contactPhone,
    'phone': phone,
    'email': email,
    'isGuest': isGuest,
    'channel': channel,
    'verifiedAt': verifiedAt?.toIso8601String(),
  };

  factory AuthUser.fromJson(Map<String, dynamic> json) => AuthUser(
    id: json['id']?.toString(),
    name: json['name']?.toString(),
    contactPhone: json['contactPhone']?.toString(),
    phone: json['phone']?.toString(),
    email: json['email']?.toString(),
    isGuest: json['isGuest'] == true,
    channel: json['channel']?.toString(),
    verifiedAt: json['verifiedAt'] != null
        ? DateTime.tryParse(json['verifiedAt'].toString())
        : null,
  );
}
