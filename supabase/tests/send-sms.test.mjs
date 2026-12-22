import test from "node:test";
import assert from "node:assert/strict";
import { handleSms } from "../functions/send-sms/handler.ts";

const env = key => key === "SEND_SMS_HOOK_SECRET" ? "v1,whsec_test" : "fixture";
const payload = phone => ({ user: { phone }, sms: { otp: "012345" } });
const request = () => new Request("https://test.invalid", {
    method: "POST", body: "raw", headers: { "webhook-id": "test" },
});

test("local and international phones preserve the intended recipient and OTP", async () => {
    for (const [phone, expected] of [
        ["777000001", "967777000001"], ["0777000001", "967777000001"],
        ["+967777000001", "967777000001"], ["0033123456789", "33123456789"],
    ]) {
        let body;
        const response = await handleSms(request(), env, (secret, raw, headers) => {
            assert.equal(secret, "test");
            assert.equal(raw, "raw");
            assert.equal(headers["webhook-id"], "test");
            return payload(phone);
        }, async (_, options) => {
            body = JSON.parse(options.body);
            return new Response("{}");
        });
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), {});
        assert.equal(body.to, expected);
        assert.deepEqual(body.template.components.map(c => c.parameters[0].text), ["012345", "012345"]);
    }
});

test("invalid signatures and malformed payloads never reach WhatsApp", async () => {
    let calls = 0;
    for (const [verify, status] of [
        [() => { throw Error("invalid signature"); }, 401],
        [() => payload("abc777000001"), 400],
        [() => payload(777000001), 400],
        [() => ({ user: { phone: "777000001" } }), 400],
    ]) {
        const response = await handleSms(request(), env, verify, () => { calls++; });
        assert.equal(response.status, status);
    }
    assert.equal(calls, 0);
});

test("provider failures are sanitized and distinct from signature failures", async () => {
    for (const send of [
        async () => new Response("private details", { status: 400 }),
        async () => { throw Error("private details"); },
    ]) {
        const response = await handleSms(request(), env, () => payload("777000001"), send);
        assert.equal(response.status, 502);
        const { error } = await response.json();
        assert.equal(error.http_code, 502);
        assert.doesNotMatch(error.message, /private details/);
    }
});
