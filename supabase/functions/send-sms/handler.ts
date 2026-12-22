interface SendSmsHookPayload {
    user?: {
        phone?: string;
    };
    sms?: {
        otp?: string;
    };
}

function normalizePhoneForWhatsApp(rawPhone: string): string {
    const number = rawPhone.trim().replace(/[\s()-]/g, "").replace(/^00/, "+");
    if (/^0?7[0-9]{8}$/.test(number)) return "967" + number.slice(-9);
    return /^\+?[1-9][0-9]{7,14}$/.test(number) ? number.replace(/^\+/, "") : "";
}

function failure(status: number, message: string): Response {
    return Response.json({ error: { http_code: status, message } }, { status });
}

export async function handleSms(
    req: Request,
    env: (key: string) => string | undefined,
    verify: (secret: string, body: string, headers: Record<string, string>) => unknown,
    send: typeof fetch,
): Promise<Response> {
    if (req.method !== "POST") return failure(405, "Method not allowed");
    const secret = env("SEND_SMS_HOOK_SECRET")?.trim().replace(/^v1,whsec_/, "");
    if (!secret) return failure(500, "SMS hook is not configured");

    let payload: SendSmsHookPayload;
    try {
        const body = await req.text();
        payload = verify(secret, body, Object.fromEntries(req.headers)) as SendSmsHookPayload;
    } catch {
        return failure(401, "Invalid webhook signature or payload");
    }

    const phone = payload?.user?.phone;
    const recipientPhone = typeof phone === "string" ? normalizePhoneForWhatsApp(phone) : "";
    const otp = payload?.sms?.otp;
    if (!recipientPhone || typeof otp !== "string" || !/^[0-9]+$/.test(otp)) {
        return failure(400, "Invalid phone or OTP");
    }

    try {
        const waToken = env("WHATSAPP_ACCESS_TOKEN") ?? "";
        const waPhoneNumberId = env("WHATSAPP_PHONE_NUMBER_ID") ?? "";
        const waTemplateName = env("WHATSAPP_OTP_TEMPLATE") ?? "otp_verification";
        const waLanguageCode = env("WHATSAPP_TEMPLATE_LANG") ?? "ar";
        const waApiVersion = env("WHATSAPP_API_VERSION") ?? "v21.0";

        if (!waToken || !waPhoneNumberId) {
            return failure(500, "WhatsApp is not configured");
        }

        const metaUrl = `https://graph.facebook.com/${waApiVersion}/${waPhoneNumberId}/messages`;

        const metaResponse = await send(metaUrl, {
            method: "POST",
            signal: AbortSignal.timeout(4000),
            headers: {
                Authorization: `Bearer ${waToken}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                messaging_product: "whatsapp",
                recipient_type: "individual",
                to: recipientPhone,
                type: "template",
                template: {
                    name: waTemplateName,
                    language: { code: waLanguageCode },
                    components: [
                        {
                            type: "body",
                            parameters: [{ type: "text", text: otp }],
                        },
                        {
                            type: "button",
                            sub_type: "url",
                            index: "0",
                            parameters: [{ type: "text", text: otp }],
                        },
                    ],
                },
            }),
        });

        await metaResponse.body?.cancel();
        if (!metaResponse.ok) return failure(502, "WhatsApp rejected the request");
        return Response.json({});
    } catch {
        return failure(502, "WhatsApp delivery unavailable");
    }
}
