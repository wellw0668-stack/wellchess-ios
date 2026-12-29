// Builds the Windows program with the C# compiler that is part of Windows (.NET Framework 4.8), so no SDK is needed.
// windows/lib must hold three files of the Microsoft.Web.WebView2 package (nuget.org): lib/net462 Microsoft.Web.WebView2.Core.dll
// and Microsoft.Web.WebView2.WinForms.dll, runtimes/win-x64/native WebView2Loader.dll.
// Output: windows/out/WellChess/ and windows/out/WellChess-<version>-windows.zip. Run `npm run build` first.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const win = join(root, 'windows'), lib = join(win, 'lib'), out = join(win, 'out'), app = join(out, 'WellChess');
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const windir = process.env.WINDIR || 'C:\\Windows';
const csc = join(windir, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
const dlls = ['Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll', 'WebView2Loader.dll'];
for (const f of [csc, ...dlls.map((d) => join(lib, d))]) if (!existsSync(f)) throw new Error(`missing ${f}`);

rmSync(out, { recursive: true, force: true });
mkdirSync(app, { recursive: true });
const info = join(out, 'AssemblyInfo.cs');
writeFileSync(info, `using System.Reflection;
[assembly: AssemblyTitle("WellChess")]
[assembly: AssemblyProduct("WellChess")]
[assembly: AssemblyVersion("${version}.0")]
[assembly: AssemblyInformationalVersion("${version}")]
`);
const sources = readdirSync(join(win, 'src')).filter((f) => f.endsWith('.cs')).map((f) => join(win, 'src', f));
execFileSync(csc, ['/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/warn:4', '/warnaserror+',
  `/out:${join(app, 'WellChess.exe')}`, `/win32icon:${join(win, 'app.ico')}`, `/win32manifest:${join(win, 'app.manifest')}`,
  ...['System.dll', 'System.Core.dll', 'System.Drawing.dll', 'System.Windows.Forms.dll', 'System.Web.Extensions.dll', join(lib, dlls[0]), join(lib, dlls[1])].map((r) => `/reference:${r}`),
  info, ...sources], { stdio: 'inherit' });

for (const d of dlls) cpSync(join(lib, d), join(app, d));
cpSync(join(win, 'WellChess.exe.config'), join(app, 'WellChess.exe.config'));
cpSync(join(root, 'ios', 'WellChess', 'Web'), join(app, 'web'), { recursive: true });
const zip = `WellChess-${version}-windows.zip`;
execFileSync(join(windir, 'System32', 'tar.exe'), ['-a', '-c', '-f', zip, 'WellChess'], { cwd: out, stdio: 'inherit' });
console.log(zip, statSync(join(out, zip)).size, 'bytes');
