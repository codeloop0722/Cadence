import { startCadenceHost } from './app.js';

async function main() {
  const runtime = await startCadenceHost({ logger: false, printSetupCredential: false });
  console.log('');
  console.log('Cadence 本机服务已启动');
  console.log(`界面地址： ${runtime.origin}`);
  console.log(`数据目录： ${runtime.dataDir}`);
  if (runtime.setupRequired()) {
    console.log(`首次设置凭据： ${runtime.getSetupCredential()}`);
    console.log(`凭据文件： ${runtime.setupCredentialPath}`);
    console.log('首次设置凭据仅用于创建本机首个账号，创建成功后立即作废。');
  } else {
    console.log('首个账号已存在，请直接登录。');
  }
  console.log('');

  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    await runtime.close();
    process.exit(0);
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

main().catch((error) => {
  console.error(`Cadence 启动失败：${error.message}`);
  process.exitCode = 1;
});
