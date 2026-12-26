import { handle } from 'hono/cloudflare-pages';
import { createApp } from '../../server/app.mjs';

const app = createApp((c) => c.env.DB);

export const onRequest = handle(app);
