import re, json, sys
md = open(sys.argv[1], encoding='utf-8').read().split('\n')
st = open(sys.argv[2], encoding='utf-8').read()
strings = [json.loads(m) for m in re.findall(r'"(?:[^"\\]|\\.)*"', st)]
blob = '\n'.join(strings)
start = next(i for i,l in enumerate(md) if l.startswith('## 프롤로그')); end = next(i for i,l in enumerate(md) if l.startswith('### 부록'))
miss = []
for l in md[start:end]:
    l = l.replace('\\~','~').replace('\\[','[').replace('\\]',']').replace('&#91;','[').strip()
    if not l or l.startswith('#') or l.startswith('▶') or l == '---' or l.startswith('|') or l.startswith('{') or l.startswith('**【') or l.startswith('**— END'): continue
    if l.startswith('- ['):
        m = re.match(r'- \[.\] (.*?) → ', l); pieces=[m.group(1)]
    else:
        l = re.sub(r'〔[^〕]*〕', '\n', l)
        l = re.sub(r'\s*→\s*[A-Z][\w-]*\s*$', '', l)
        pieces = []
        for part in l.split('\n'):
            part = part.strip()
            if not part: continue
            m = re.match(r'\*\*([^*]+)\*\*: "(.*)"(.*)$', part)
            if m:
                pieces.append(m.group(2)); 
                if m.group(3).strip(): pieces.append(m.group(3).strip())
            else:
                pieces.append(part.lstrip('> ').strip())
    for p in pieces:
        if p and p not in blob: miss.append(p)
print(len(miss)); [print(' -', x) for x in miss]
