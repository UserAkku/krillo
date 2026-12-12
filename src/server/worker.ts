import { handle } from './index';

export default {
  async fetch(request: Request, _env: unknown, ctx: { waitUntil: (p: Promise<unknown>) => void }): Promise<Response> {
    return handle(request, { waitUntil: ctx.waitUntil.bind(ctx) });
  },
};
