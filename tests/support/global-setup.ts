import { execSync } from 'node:child_process';
import { cpSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import './env';

export default function globalSetup() {
  const env = { ...process.env };

  execSync('npx prisma generate --schema server/prisma/schema.prisma', {
    stdio: 'inherit',
    env,
  });

  // When both root and server/node_modules exist locally, Prisma generates into
  // server/node_modules/.prisma/client. Sync it into root node_modules so tests
  // importing @prisma/client from the repo root always see the latest schema.
  const serverPrismaClient = resolve('server/node_modules/.prisma/client');
  const rootPrismaClient = resolve('node_modules/.prisma/client');
  if (existsSync(serverPrismaClient) && existsSync(rootPrismaClient)) {
    cpSync(serverPrismaClient, rootPrismaClient, { recursive: true, force: true });
  }

  execSync(
    'npx prisma db push --schema server/prisma/schema.prisma --skip-generate --accept-data-loss',
    {
      stdio: 'inherit',
      env,
    },
  );
}
