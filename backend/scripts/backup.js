#!/usr/bin/env node
/**
 * Script de respaldo automático de PostgreSQL (EducaSuite 360).
 * - Genera un volcado lógico con `pg_dump --no-owner --no-acl` comprimido en `.sql.gz`.
 * - Aplica retención de las últimas N copias (por defecto 14).
 * - Destino configurable por entorno:
 *   - BACKUP_DEST=local (carpeta definida en BACKUP_DIR, por defecto ./backups)
 *   - BACKUP_DEST=s3 (almacenamiento S3 compatible con firma SigV4 nativa, sin dependencias extra)
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const zlib = require('zlib');
const crypto = require('crypto');
const { spawn } = require('child_process');

function resolveDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const user = encodeURIComponent(process.env.DB_USER || 'postgres');
  const password = encodeURIComponent(process.env.DB_PASSWORD || 'postgres');
  const host = process.env.DB_HOST || 'localhost';
  const port = process.env.DB_PORT || '5433';
  const dbName = process.env.DB_NAME || 'plataforma_cursos';
  return `postgresql://${user}:${password}@${host}:${port}/${dbName}`;
}

function buildBackupFilename(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = [
    date.getUTCFullYear(),
    pad(date.getUTCMonth() + 1),
    pad(date.getUTCDate()),
    '-',
    pad(date.getUTCHours()),
    pad(date.getUTCMinutes()),
    pad(date.getUTCSeconds()),
  ].join('');
  return `educasuite-backup-${stamp}.sql.gz`;
}

function parseRetentionCount() {
  const raw = parseInt(process.env.BACKUP_RETENTION_COUNT || '14', 10);
  return Number.isFinite(raw) && raw >= 1 ? raw : 14;
}

/**
 * Ejecuta `pg_dump` y comprime la salida en gzip hacia `outputPath`.
 */
function runPgDumpGzip(databaseUrl, outputPath) {
  return new Promise((resolve, reject) => {
    const pgDumpBin = process.env.PG_DUMP_PATH || 'pg_dump';
    const args = ['--no-owner', '--no-acl', '--format=plain', databaseUrl];

    const child = spawn(pgDumpBin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const gzip = zlib.createGzip({ level: 9 });
    const outStream = fs.createWriteStream(outputPath);

    let stderrData = '';
    child.stderr.on('data', (chunk) => {
      stderrData += chunk.toString();
    });

    child.on('error', (err) => {
      outStream.destroy();
      reject(
        new Error(
          `No se pudo iniciar "${pgDumpBin}". Asegúrate de tener postgresql-client instalado (${err.message}).`,
        ),
      );
    });

    outStream.on('error', reject);
    gzip.on('error', reject);

    child.stdout.pipe(gzip).pipe(outStream);

    let exitCode = null;
    let streamFinished = false;

    const maybeComplete = () => {
      if (exitCode === null || !streamFinished) return;
      if (exitCode !== 0) {
        reject(new Error(`pg_dump finalizó con código ${exitCode}: ${stderrData.trim()}`));
        return;
      }
      resolve(outputPath);
    };

    child.on('close', (code) => {
      exitCode = code;
      maybeComplete();
    });

    outStream.on('finish', () => {
      streamFinished = true;
      maybeComplete();
    });
  });
}

/**
 * Guarda la copia en carpeta local y elimina los respaldos más antiguos excediendo `retentionCount`.
 */
function applyLocalRetention(backupDir, retentionCount) {
  const entries = fs
    .readdirSync(backupDir, { withFileTypes: true })
    .filter((d) => d.isFile() && /^educasuite-backup-.*\.sql\.gz$/.test(d.name))
    .map((d) => {
      const fullPath = path.join(backupDir, d.name);
      const stat = fs.statSync(fullPath);
      return { name: d.name, fullPath, mtimeMs: stat.mtimeMs };
    })
    .sort((a, b) => b.name.localeCompare(a.name));

  const toDelete = entries.slice(retentionCount);
  for (const item of toDelete) {
    fs.unlinkSync(item.fullPath);
    console.log(`[backup] Retención local: eliminado respaldo antiguo ${item.name}`);
  }
  return { kept: Math.min(entries.length, retentionCount), deleted: toDelete.length };
}

function saveToLocalDir(tempFilePath, fileName, retentionCount) {
  const backupDir = path.resolve(process.env.BACKUP_DIR || path.join(__dirname, '..', 'backups'));
  fs.mkdirSync(backupDir, { recursive: true });
  const targetPath = path.join(backupDir, fileName);
  fs.copyFileSync(tempFilePath, targetPath);
  const retention = applyLocalRetention(backupDir, retentionCount);
  return { targetPath, ...retention };
}

/* ============================================================================
 * Cliente ligero AWS Signature V4 para S3 compatible (R2, MinIO, AWS S3, etc.)
 * ========================================================================== */

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key, data) {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function encodeRfc3986(str) {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function buildCanonicalQuery(searchParams) {
  const entries = [];
  for (const [k, v] of searchParams.entries()) {
    entries.push([encodeRfc3986(k), encodeRfc3986(v)]);
  }
  entries.sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])));
  return entries.map(([k, v]) => `${k}=${v}`).join('&');
}

function getS3Config() {
  const endpointRaw = (process.env.BACKUP_S3_ENDPOINT || '').trim();
  const bucket = (process.env.BACKUP_S3_BUCKET || '').trim();
  const accessKeyId = (process.env.BACKUP_S3_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.BACKUP_S3_SECRET_ACCESS_KEY || '').trim();
  const region = (process.env.BACKUP_S3_REGION || 'us-east-1').trim();
  const prefix = (process.env.BACKUP_S3_PREFIX || 'backups/').replace(/^\/+/, '').replace(/\/?$/, '/');
  const forcePathStyle = (process.env.BACKUP_S3_FORCE_PATH_STYLE || 'true').toLowerCase() !== 'false';

  if (!endpointRaw || !bucket || !accessKeyId || !secretAccessKey) {
    throw new Error(
      'Faltan variables obligatorias para BACKUP_DEST=s3: BACKUP_S3_ENDPOINT, BACKUP_S3_BUCKET, BACKUP_S3_ACCESS_KEY_ID y BACKUP_S3_SECRET_ACCESS_KEY.',
    );
  }

  return { endpointRaw, bucket, accessKeyId, secretAccessKey, region, prefix, forcePathStyle };
}

async function s3SignedRequest({ method, key = '', query = {}, body = Buffer.alloc(0), contentType, cfg }) {
  const endpointUrl = new URL(cfg.endpointRaw);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(body);

  let hostHeader = endpointUrl.host;
  let pathPrefix = endpointUrl.pathname.replace(/\/+$/, '');
  if (cfg.forcePathStyle) {
    pathPrefix = `${pathPrefix}/${cfg.bucket}`;
  } else {
    hostHeader = `${cfg.bucket}.${endpointUrl.host}`;
  }

  const encodedKey = key
    ? key
        .split('/')
        .map((seg) => encodeRfc3986(seg))
        .join('/')
    : '';
  const canonicalUri = `${pathPrefix}/${encodedKey}`.replace(/\/+/g, '/');

  const url = new URL(`${endpointUrl.protocol}//${hostHeader}${canonicalUri}`);
  for (const [qk, qv] of Object.entries(query)) {
    if (qv !== undefined && qv !== null && qv !== '') {
      url.searchParams.set(qk, String(qv));
    }
  }

  const headersToSign = {
    host: hostHeader,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (contentType) {
    headersToSign['content-type'] = contentType;
  }

  const sortedHeaderKeys = Object.keys(headersToSign).sort();
  const canonicalHeaders = sortedHeaderKeys.map((k) => `${k}:${headersToSign[k]}\n`).join('');
  const signedHeaders = sortedHeaderKeys.join(';');
  const canonicalQuery = buildCanonicalQuery(url.searchParams);

  const canonicalRequest = [
    method.toUpperCase(),
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, cfg.region);
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(url.toString(), {
    method,
    headers: {
      ...headersToSign,
      Authorization: authorization,
    },
    body: method === 'GET' || method === 'HEAD' || method === 'DELETE' ? undefined : body,
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`S3 ${method} ${canonicalUri} devolvió ${res.status}: ${text}`);
  }
  return text;
}

function parseS3KeysFromXml(xml, prefix) {
  const keys = [];
  const regex = /<Key>([^<]+)<\/Key>/g;
  let match;
  while ((match = regex.exec(xml)) !== null) {
    const k = match[1];
    const base = path.posix.basename(k);
    if (k.startsWith(prefix) && /^educasuite-backup-.*\.sql\.gz$/.test(base)) {
      keys.push(k);
    }
  }
  return keys.sort((a, b) => b.localeCompare(a));
}

async function uploadToS3AndApplyRetention(tempFilePath, fileName, retentionCount) {
  const cfg = getS3Config();
  const objectKey = `${cfg.prefix}${fileName}`;
  const buffer = fs.readFileSync(tempFilePath);

  await s3SignedRequest({
    method: 'PUT',
    key: objectKey,
    body: buffer,
    contentType: 'application/gzip',
    cfg,
  });

  const listXml = await s3SignedRequest({
    method: 'GET',
    query: { 'list-type': '2', prefix: cfg.prefix, 'max-keys': '1000' },
    cfg,
  });

  const keys = parseS3KeysFromXml(listXml, cfg.prefix);
  const toDelete = keys.slice(retentionCount);

  for (const oldKey of toDelete) {
    await s3SignedRequest({ method: 'DELETE', key: oldKey, cfg });
    console.log(`[backup] Retención S3: eliminado respaldo antiguo ${oldKey}`);
  }

  return {
    objectKey,
    bucket: cfg.bucket,
    kept: Math.min(keys.length, retentionCount),
    deleted: toDelete.length,
  };
}

async function main() {
  const dest = (process.env.BACKUP_DEST || 'local').trim().toLowerCase();
  const retentionCount = parseRetentionCount();
  const fileName = buildBackupFilename();
  const tempFile = path.join(os.tmpdir(), fileName);
  const databaseUrl = resolveDatabaseUrl();

  console.log(`[backup] Iniciando respaldo (${dest}) con retención de ${retentionCount} copias...`);

  try {
    await runPgDumpGzip(databaseUrl, tempFile);
    const sizeBytes = fs.statSync(tempFile).size;
    console.log(`[backup] Volcado comprimido generado (${(sizeBytes / 1024).toFixed(1)} KB).`);

    if (dest === 's3') {
      const result = await uploadToS3AndApplyRetention(tempFile, fileName, retentionCount);
      console.log(
        `[backup] Subido a s3://${result.bucket}/${result.objectKey} (conservados: ${result.kept}, eliminados: ${result.deleted}).`,
      );
    } else if (dest === 'local') {
      const result = saveToLocalDir(tempFile, fileName, retentionCount);
      console.log(
        `[backup] Guardado en ${result.targetPath} (conservados: ${result.kept}, eliminados: ${result.deleted}).`,
      );
    } else {
      throw new Error(`BACKUP_DEST="${dest}" no es válido. Usa "local" o "s3".`);
    }
  } finally {
    if (fs.existsSync(tempFile)) {
      fs.unlinkSync(tempFile);
    }
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[backup] Error:', err.message || err);
    process.exit(1);
  });
}

module.exports = {
  buildBackupFilename,
  parseRetentionCount,
  applyLocalRetention,
  parseS3KeysFromXml,
};
