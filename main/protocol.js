// cosmic://app/<영역>/<파일> — 앱 화면·번들 에셋·사용자 라이브러리를 한 출처로 제공 (매핑된 폴더 밖 접근 차단)
const { protocol, net } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

function registerScheme() {
  protocol.registerSchemesAsPrivileged([
    { scheme: 'cosmic', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
  ]);
}

// roots: { renderer: 폴더, assets: 폴더, space: 폴더, library: 폴더 }
function handle(roots) {
  protocol.handle('cosmic', (request) => {
    const url = new URL(request.url);
    const [area, ...rest] = decodeURIComponent(url.pathname).replace(/^\/+/, '').split('/');
    const base = url.hostname === 'app' ? roots[area] : null;
    if (!base) return new Response('Not found', { status: 404 });

    const root = path.resolve(base);
    const file = path.resolve(root, rest.join('/'));
    if (!file.startsWith(root + path.sep)) return new Response('Forbidden', { status: 403 });

    return net.fetch(pathToFileURL(file).href, { headers: request.headers });
  });
}

module.exports = { registerScheme, handle };
