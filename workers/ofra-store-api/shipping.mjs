export const SHIPPING_GOVERNORATES = Object.freeze([
  'أمانة العاصمة',
  'صنعاء',
  'عدن',
  'تعز',
  'إب',
  'الحديدة',
  'حضرموت',
  'ذمار',
  'مأرب',
  'عمران',
  'صعدة',
  'الضالع',
  'لحج',
  'أبين',
  'شبوة',
  'المهرة',
  'الجوف',
  'ريمة',
  'المحويت',
  'حجة',
  'البيضاء',
  'سقطرى',
]);

function amount(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function defaultFee(settings, governorate) {
  if (governorate === 'صنعاء' || governorate === 'أمانة العاصمة') {
    return amount(settings.shipping_sanaa_yer ?? settings.sanaa_shipping_yer, 1500);
  }
  return amount(settings.shipping_other_yer ?? settings.governorates_shipping_yer, 3500);
}

function list(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function isActive(value) {
  return value !== false && value !== 'false' && value !== 0;
}

export function normalizeShipping(settings = {}) {
  const configured = list(settings.shipping_zones);
  const legacySocial = settings.social_links && typeof settings.social_links === 'object'
    ? settings.social_links.__shipping_zones
    : null;
  const source = configured.length ? configured : list(legacySocial);
  return SHIPPING_GOVERNORATES.map((name) => {
    const row = source.find((item) =>
      item && String(item.governorate ?? item.name ?? '').trim() === name
    ) || null;
    const areas = list(row?.areas ?? row?.districts ?? row?.zones)
      .filter((area) => area && typeof area === 'object')
      .map((area, index) => ({
        id: String(area.id ?? area.zone_id ?? `${name}-${index}`),
        name: String(area.name ?? area.title ?? area.district ?? '').trim(),
        fee_yer: amount(area.fee_yer ?? area.shipping_yer ?? area.price, 0),
        is_active: isActive(area.is_active),
      }))
      .filter((area) => area.name.length > 0);
    return {
      governorate: name,
      fee_yer: amount(
        row?.fee_yer ?? row?.shipping_yer ?? row?.price,
        defaultFee(settings, name)
      ),
      is_active: isActive(row?.is_active),
      areas,
    };
  });
}

export function resolveShipping(
  settings,
  governorate,
  zoneId = null,
  customAreaName = null
) {
  const row = normalizeShipping(settings).find(
    (item) => item.governorate === String(governorate || '').trim()
  );
  if (!row || !row.is_active) throw new Error('invalid_governorate');

  const customName = String(customAreaName ?? '').trim();
  if (customName.length > 120 || /[\u0000-\u001f\u007f]/.test(customName)) {
    throw new Error('invalid_shipping_area');
  }

  if (zoneId !== null && String(zoneId).trim()) {
    if (customName) throw new Error('invalid_shipping_area');
    const area = row.areas.find(
      (item) => item.id === String(zoneId).trim() && item.is_active
    );
    if (!area) throw new Error('invalid_shipping_zone');
    return { feeYer: area.fee_yer, governorate: row, area };
  }

  if (row.areas.some((area) => area.is_active) && !customName) {
    throw new Error('shipping_zone_required');
  }
  return {
    feeYer: row.fee_yer,
    governorate: row,
    area: null,
    customAreaName: customName || null,
  };
}

export function flattenShippingAreas(governorates) {
  return governorates.flatMap((row) =>
    row.areas.map((area) => ({
      ...area,
      governorate: row.governorate,
      governorate_is_active: row.is_active,
    }))
  );
}
