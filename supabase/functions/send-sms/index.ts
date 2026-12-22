import { Webhook } from "npm:standardwebhooks@1.0.0";

import { handleSms } from "./handler.ts";

Deno.serve((req: Request) => handleSms(
    req,
    (key) => Deno.env.get(key),
    (secret, body, headers) => new Webhook(secret).verify(body, headers),
    fetch,
));
