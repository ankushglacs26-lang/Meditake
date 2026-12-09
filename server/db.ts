import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

let memoryServer: MongoMemoryServer | null = null;
let connectionMode: 'external' | 'embedded-persistent' | 'embedded-memory' = 'embedded-memory';

export async function connectDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 1) {
    return;
  }

  const externalUri = (process.env.MONGODB_URI || '').trim();
  if (externalUri) {
    await mongoose.connect(externalUri, {
      dbName: process.env.MONGODB_DB_NAME || 'meditrack',
    });
    connectionMode = 'external';
    console.log('[MongoDB] Connected to external MongoDB instance');
    return;
  }

  const dataDir = path.resolve(process.cwd(), '.mongodb-data');
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    memoryServer = await MongoMemoryServer.create({
      instance: {
        dbName: 'meditrack',
        dbPath: dataDir,
        storageEngine: 'wiredTiger',
      },
    });
    connectionMode = 'embedded-persistent';
  } catch (err) {
    console.warn('[MongoDB] Persistent embedded directory unavailable, falling back to in-memory MongoDB:', (err as Error).message);
    memoryServer = await MongoMemoryServer.create({
      instance: {
        dbName: 'meditrack',
      },
    });
    connectionMode = 'embedded-memory';
  }

  const uri = memoryServer.getUri('meditrack');
  await mongoose.connect(uri);
  console.log(`[MongoDB] Connected (${connectionMode})`);
}

export function getDbStatus() {
  return {
    connected: mongoose.connection.readyState === 1,
    mode: connectionMode,
    dbName: mongoose.connection.name || 'meditrack',
  };
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
