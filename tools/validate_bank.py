"""Validate a weekly Thinkforge bank folder: python3 tools/validate_bank.py public/bank/week-01"""
import json, sys, os, re
SKILLS = {
 'math': 'm-number m-fraction m-ratio m-integer m-algebra m-geometry m-data m-finance m-numtheory m-counting m-logic'.split(),
 'science': 's-inquiry s-bio s-flight s-elec s-space s-matter s-energy s-data'.split(),
 'english': 'e-infer e-main e-craft e-vocab e-grammar e-argue e-create'.split(),
}
ALL = {s for v in SKILLS.values() for s in v}
KEYS = 'id skill diff boss title prompt answerType answerLabel finalAnswer accept hints solution rubric funFact diagramSvg'.split()
folder = sys.argv[1]
errors, ids, count = [], set(), {}
for f in sorted(os.listdir(folder)):
    if not f.endswith('.json'): continue
    data = json.load(open(os.path.join(folder, f), encoding='utf-8'))
    for i, p in enumerate(data):
        where = f'{f}[{i}] {p.get("id")}'
        for k in KEYS:
            if k not in p: errors.append(f'{where}: missing {k}')
        if p.get('id') in ids: errors.append(f'{where}: duplicate id')
        ids.add(p.get('id'))
        if p.get('skill') not in ALL: errors.append(f'{where}: bad skill {p.get("skill")}')
        if p.get('answerType') not in ('number', 'short', 'explain', 'writing', 'visual'): errors.append(f'{where}: bad answerType')
        vis = p.get('visual')
        if p.get('answerType') == 'visual' and not (isinstance(vis, dict) and vis.get('kind') in ('numberline', 'grid', 'shade', 'bars', 'circuit')): errors.append(f'{where}: visual answerType needs a visual tool')
        if vis is not None and not (isinstance(vis, dict) and vis.get('kind') in ('numberline', 'grid', 'shade', 'bars', 'circuit', 'lab')): errors.append(f'{where}: bad visual')
        if p.get('answerType') in ('number', 'short') and not str(p.get('finalAnswer', '')).strip(): errors.append(f'{where}: checkable type without finalAnswer')
        if len(p.get('hints', [])) != 3: errors.append(f'{where}: hints != 3')
        if not 2 <= len(p.get('rubric', [])) <= 4: errors.append(f'{where}: rubric not 2-4')
        if not 1 <= int(p.get('diff', 0)) <= 5: errors.append(f'{where}: diff out of range')
        svg = p.get('diagramSvg', '')
        if svg and (not svg.lstrip().startswith('<svg') or re.search(r'<script|\son\w+\s*=|href\s*=|foreignObject', svg, re.I)): errors.append(f'{where}: unsafe svg')
        if p.get('answerType') == 'number':
            fa = str(p.get('finalAnswer', '')).replace(',', '').strip()
            if not re.match(r'^-?(\d+(\.\d+)?|\d+\s*/\s*\d+|\d+\s+\d+/\d+)$', fa): errors.append(f'{where}: number finalAnswer not plain: {fa!r}')
        count[p.get('skill')] = count.get(p.get('skill'), 0) + 1
print(f'{len(ids)} problems')
for subj, sk in SKILLS.items(): print(subj, {s: count.get(s, 0) for s in sk})
print('\n'.join(errors) if errors else 'NO ERRORS')
