import http from 'http';
import mongoose from 'mongoose';
import { Server as SocketIOServer } from 'socket.io';
import { env } from './config/env.js';
import { connectDatabase } from './config/db.js';
import { createApp } from './app.js';
import { initializeSockets } from './sockets/socketManager.js';
import { runCriticalEscalationSweep } from './services/coordinationService.js';
import { flushPendingEventOutbox } from './services/cloud/eventBusService.js';

async function startServer() {
  await connectDatabase();
  console.log('[Frostline] Connected to MongoDB');

  const app = createApp();
  const server = http.createServer(app);

  const io = new SocketIOServer(server, {
    cors: {
      origin: env.clientUrl.split(',').map((s) => s.trim().replace(/\/+$/, '')),
      credentials: true,
    },
  });

  app.set('io', io);
  initializeSockets(io);

  const escalationTimer = setInterval(() => {
    runCriticalEscalationSweep().catch((err) => {
      console.error('[Frostline] Escalation sweep error:', err.message);
    });
  }, 5 * 60 * 1000);
  escalationTimer.unref();

  const outboxTimer = setInterval(() => {
    flushPendingEventOutbox().catch((err) => {
      console.error('[Frostline] Event outbox retry failed', {
        errorCategory: err?.name || 'unknown',
      });
    });
  }, 60 * 1000);
  outboxTimer.unref();

  server.listen(env.port, () => {
    console.log(`[Frostline] API & Socket.IO server listening on port ${env.port}`);
  });

  const shutdown = (signal) => {
    console.log(`[Frostline] ${signal} received; shutting down`);
    clearInterval(escalationTimer);
    clearInterval(outboxTimer);
    io.close();
    server.close(async () => {
      await mongoose.disconnect().catch(() => {});
      process.exit(0);
    });
  };

  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('[Frostline] Fatal startup error:', err);
  process.exit(1);
});
