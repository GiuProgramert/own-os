import './load-env';
import { existsSync } from 'node:fs';
import { extname, join } from 'node:path';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { API_PREFIX } from '@repo/shared';
import { AppModule } from './app.module';

const logger = new Logger('Bootstrap');

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.setGlobalPrefix(API_PREFIX);
  // Lets DrizzleModule close its connections when the process is stopped.
  app.enableShutdownHooks();

  if (process.env.NODE_ENV === 'production') {
    serveWeb(app);
  }

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  logger.log(`API listening on http://localhost:${port}/${API_PREFIX}`);
}

// Serves the web build (apps/web/dist) from the API, so the web app's relative
// /api URLs work on a single origin. Unknown non-API page routes get
// index.html (client-side routing); unknown files and /api routes still 404.
function serveWeb(app: NestExpressApplication) {
  const webDist = join(__dirname, '..', '..', 'web', 'dist');
  const indexHtml = join(webDist, 'index.html');

  if (!existsSync(indexHtml)) {
    logger.warn(`No web build at ${webDist}: run "pnpm build" to serve the web app`);
    return;
  }

  app.useStaticAssets(webDist);
  app.use((req: Request, res: Response, next: NextFunction) => {
    const isApi = req.path === `/${API_PREFIX}` || req.path.startsWith(`/${API_PREFIX}/`);
    if (req.method !== 'GET' || isApi || extname(req.path)) return next();
    res.sendFile(indexHtml);
  });
}

void bootstrap();
