// 바탕화면에 "Cosmic Desktop" 바로가기(커스텀 아이콘)를 만드는 스크립트 — `npm run shortcut`
const path = require('path');
const { execFileSync } = require('child_process');
const electronExe = require('electron');

const root = path.resolve(__dirname, '..');
const icon = path.join(root, 'assets', 'icon', 'app.ico');
const q = (s) => `'${s.replace(/'/g, "''")}'`;

const ps = `
$ProgressPreference = 'SilentlyContinue'
$desktop = [Environment]::GetFolderPath('Desktop')
$lnk = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $desktop 'Cosmic Desktop.lnk'))
$lnk.TargetPath = ${q(electronExe)}
$lnk.Arguments = ${q(`"${root}"`)}
$lnk.WorkingDirectory = ${q(root)}
$lnk.IconLocation = ${q(`${icon},0`)}
$lnk.Description = '우주 테마 움직이는 배경화면'
$lnk.Save()
Write-Output (Join-Path $desktop 'Cosmic Desktop.lnk')
`;

// 한글 경로가 깨지지 않도록 UTF-16LE Base64 로 PowerShell 에 전달
const out = execFileSync('powershell', [
  '-NoProfile', '-ExecutionPolicy', 'Bypass',
  '-EncodedCommand', Buffer.from(ps, 'utf16le').toString('base64'),
], { encoding: 'utf8' });

console.log(`바로가기 생성 완료 → ${out.trim()}`);
