import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import * as dotenv from 'dotenv';
import * as dns from 'dns';
import { spawn } from 'child_process';
import type { Request, Response } from 'express';

dns.setServers(['8.8.8.8', '8.8.4.4']);

async function bootstrap() {
  dotenv.config();
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Room for a chat photo (sent as a data URL) on top of the usual small bodies.
  app.useBodyParser('json', { limit: '10mb' });
  app.useBodyParser('urlencoded', { extended: true, limit: '10mb' });

  app.enableCors({
    origin: process.env.FRONT_URL || 'http://localhost:5173',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    allowedHeaders: 'Content-Type, Accept',
  });

  // Desktop app only (local-app/start.ps1 sets LOCAL_APP_STOP): lets the site's
  // Quit button run stop.ps1, which closes the window and stops the API and site.
  const stopScript = process.env.LOCAL_APP_STOP;
  if (stopScript) {
    app.getHttpAdapter().post('/app/quit', (req: Request, res: Response) => {
      const from = req.socket.remoteAddress || '';
      if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(from)) {
        res.status(403).end();
        return;
      }
      res.status(202).json({ success: true });
      // stop.ps1 ends this process, so it must not die with it. Node kills its
      // plain children when it exits, and a `detached` PowerShell has no console
      // and quits before running anything; `cmd /c start` from a detached cmd
      // gives PowerShell a life of its own.
      setTimeout(() => {
        spawn(
          'cmd.exe',
          ['/c', 'start', '""', '/b', 'powershell.exe', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', stopScript],
          { detached: true, stdio: 'ignore', windowsHide: true },
        ).unref();
      }, 300);
    });
  }

  await app.listen(process.env.PORT || 3000);
}
bootstrap();
