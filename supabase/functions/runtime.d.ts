// Runtime APIs provided by Supabase Edge Functions for editors using tsc.
declare namespace Deno {
    function serve(handler: (req: Request) => Promise<Response>): unknown;
    namespace env {
        function get(key: string): string | undefined;
    }
}

declare module "npm:standardwebhooks@1.0.0" {
    export class Webhook {
        constructor(secret: string);
        verify(body: string, headers: Record<string, string>): unknown;
    }
}
