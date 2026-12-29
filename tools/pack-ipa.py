"""Put the current web bundle and version into a copy of an unsigned WellChess IPA.

Usage: python tools/pack-ipa.py <base.ipa> <out.ipa>
Only valid while the Swift code is unchanged since the base IPA was built, and only for an unsigned IPA:
a signature would cover the replaced files.
"""
import json
import plistlib
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / 'ios' / 'WellChess' / 'Web'
APP = 'Payload/WellChess.app/'


def main(base: Path, out: Path) -> None:
    version = json.loads((ROOT / 'package.json').read_text('utf-8'))['version']
    web = {f'{APP}Web/{p.relative_to(WEB).as_posix()}': p.read_bytes() for p in WEB.rglob('*') if p.is_file()}
    replaced = 0
    with zipfile.ZipFile(base) as src, zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as dst:
        names = set(src.namelist())
        if f'{APP}_CodeSignature/CodeResources' in names:
            sys.exit('The base IPA is signed. Use the unsigned one.')
        for info in src.infolist():
            data = src.read(info)
            if info.filename in web:
                new = web.pop(info.filename)
                replaced += new != data
                data = new
            elif info.filename == f'{APP}Info.plist':
                plist = plistlib.loads(data)
                plist['CFBundleShortVersionString'] = version
                data = plistlib.dumps(plist, fmt=plistlib.FMT_BINARY)
            dst.writestr(info, data, zipfile.ZIP_STORED if info.is_dir() else zipfile.ZIP_DEFLATED)
        template = src.getinfo(f'{APP}Web/wellchess.js')
        for name, data in web.items():
            info = zipfile.ZipInfo(name, template.date_time)
            info.external_attr = template.external_attr
            info.create_system = template.create_system
            dst.writestr(info, data, zipfile.ZIP_DEFLATED)
    print(f'{out.name}: version {version}, {replaced} web files changed, {len(web)} added, {out.stat().st_size} bytes')


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
