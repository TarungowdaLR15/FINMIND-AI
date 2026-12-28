import 'dotenv/config';

async function main() {
  const { runGlobalUniverseSync } = await import('../src/server/universeSync.ts');
  const { pool } = await import('../src/db/index.ts');
  const start = Date.now();
  console.log('FINMIND AI — Global Stock Universe Sync Starting...');
  try {
    const result = await runGlobalUniverseSync({
      includeOpenFigiSample: false,
      onProgress: (msg) => console.log(`[${((Date.now() - start) / 1000).toFixed(1)}s] ${msg}`),
    });
    console.log('\n=== SYNC COMPLETE ===');
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await pool.end().catch(() => {});
  }
}

main().catch((err) => {
  console.error('SYNC FAILED:', err);
  process.exit(1);
});
