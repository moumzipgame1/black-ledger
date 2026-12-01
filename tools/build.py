# src/ 를 한 파일짜리 dist/index.html 로 묶는다 (아티팩트·간편 배포용). 그림은 img/ 폴더를 그대로 참조.
import re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
src = root / 'src'
html = (src/'index.html').read_text(encoding='utf-8')
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>\n' + (src/'style.css').read_text(encoding='utf-8') + '\n</style>')
def inline(m):
    return '<script>\n' + (src/m.group(1)).read_text(encoding='utf-8') + '\n</script>'
html = re.sub(r'<script src="([\w.]+)"></script>', inline, html)
out = root / 'dist'; out.mkdir(exist_ok=True)
(out/'index.html').write_text(html, encoding='utf-8')
print('dist/index.html', len(html))
