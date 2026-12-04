#!/usr/bin/env node
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire, isBuiltin } from 'node:module';
import path from 'node:path';

const [distDir, deployDir] = process.argv.slice(2);
const requireFromDeploy = createRequire(
  path.resolve(deployDir, 'dist/main.js'),
);

const packages = new Set();
const unparsed = [];
for (const file of readdirSync(distDir, { recursive: true })) {
  if (!file.endsWith('.js')) continue;
  const code = readFileSync(path.join(distDir, file), 'utf8');
  const matches = [...code.matchAll(/require\(\s*(["'])([^"']+)\1\s*\)/g)];
  if ((code.match(/\brequire\s*\(/g)?.length ?? 0) !== matches.length)
    unparsed.push(file);
  for (const [, , specifier] of matches) {
    if (!specifier.startsWith('.') && !isBuiltin(specifier))
      packages.add(specifier);
  }
}

if (unparsed.length > 0) {
  console.error(
    `✖ 형태를 해석하지 못한 require가 있는 파일: ${unparsed.join(', ')}`,
  );
  console.error(
    'scripts/check-api-runtime-deps.js의 정규식이 이 형태를 읽도록 고쳐주세요.',
  );
  process.exit(1);
}

if (packages.size === 0) {
  console.error(
    `✖ ${distDir}에서 require한 외부 패키지를 찾지 못했습니다. 빌드 형식이 바뀌었는지 확인해주세요.`,
  );
  process.exit(1);
}

const missing = [];
for (const specifier of packages) {
  try {
    requireFromDeploy.resolve(specifier);
  } catch (error) {
    missing.push(`  - ${specifier}: ${error.message.split('\n')[0]}`);
  }
}

if (missing.length > 0) {
  console.error(
    `✖ 운영 이미지에서 찾을 수 없는 패키지:\n${missing.join('\n')}`,
  );
  process.exit(1);
}

console.log(`✔ api 런타임 의존성 누락 없음 (검사한 패키지 ${packages.size}개)`);
