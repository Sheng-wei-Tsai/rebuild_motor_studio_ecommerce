"""Rebuild Japanese KYMCO catalog evidence, never treat overseas models as domestic.

Requires pdftotext and curl. Cache files live in ky3. Release year denotes
the catalog edition, not a claim about all vehicles of a model year.
"""
import csv
import re
import subprocess
from pathlib import Path

CACHE = Path('ky3')
CACHE.mkdir(exist_ok=True)
BOOKS = [
    ('125cc_NEW', 'SR25JC', 'RACING S 125 雷霆 S', '2017'),
    ('100_110cc', 'SE22AC', 'VJR 110', '2016'),
    ('100_110cc', 'SE22AD', 'VJR 110', '2017'),
    ('125cc_CLASSIC', 'KD25SS', 'Agility 125 10吋', '2016'),
    ('125cc_CLASSIC', 'KN25CD', 'Agility 125', '2017'),
]
LABELS = {
    'WEIGHT SET CLUTCH':'離合器蹄片','SCREEN OIL FILTER':'機油濾網',
    'FUEL FILTER ASSEMBLY':'汽油濾芯','FACE COMP.. MOVABLE DRIVE':'普利盤',
    'FACE MOVABLE DRIVE':'普利盤','FACE COMP.. DRIVE':'風葉盤',
    'FACE ASSY DRIVEN':'後組開閉盤','FACE COMP MOVABLE DRIVEN':'後組開閉盤',
    'BELT DRIVE':'傳動皮帶', 'DRIVE BELT':'傳動皮帶',
    'ELEMENT COMP AIR/C':'空濾', 'ELEMENT AIR/C':'空濾',
    'OIL SEAL':'油封', 'SEAL DRIVEN FACE':'後組油封',
    'ROLLER SET WEIGHT':'普利珠', 'ROLLER WEIGHT':'普利珠', 'WEIGHT ROLLER':'普利珠',
    'FACE COMP MOVABLE DRIVE':'普利盤', 'FACE DRIVE':'風葉盤',
    'PAD SET':'煞車來令片', 'SHOE SET BRAKE':'煞車皮',
    'PLUG SPARK':'火星塞', 'SPARK PLUG':'火星塞',
    'WEIGHT CLUTCH':'離合器蹄片', 'SPRING CLUTCH':'離合器彈簧',
    'CLUTCH':'離合器','BEARING':'軸承','GASKET':'墊片','O-RING':'O型環',
    'FILTER OIL':'機油濾芯','STRAINER OIL':'機油濾網','BATTERY':'電瓶',
    'TIRE':'輪胎','DISK FR BRAKE':'前煞車碟盤','DISK RR BRAKE':'後煞車碟盤',
}
rows = {}
for family, code, name, year in BOOKS:
    url = f'https://kymco.jp/files/parts_catalog_pdf/{family}/{code}.pdf'
    dest = CACHE / f'{code}.pdf'
    if not dest.exists():
        subprocess.run(['curl','-fsSL','--max-time','45',url,'-o',str(dest)],check=True)
    pages = subprocess.check_output(['pdftotext','-layout',str(dest),'-']).decode().split('\f')
    assert code+'(JP)' in pages[0] and 'Release Date : '+year in pages[0]
    model = f'海外版 日本 {name} {code}（{year}年版目錄）'
    for page, text in enumerate(pages,1):
        for line in text.splitlines():
            m = re.match(r'^\s*([0-9A-Z]{5})\s+([0-9A-Z]{5}-[0-9A-Z]{3,5}(?:-[0-9A-Z]{2,6})?)\s+(.+?)\s{2,}',line)
            if not m:
                continue
            ref, no, item = m.groups()
            if ref != no[:5] or not re.match('[A-Z0-9]',item):
                continue
            item = item.replace(',','，').replace('"','吋')
            for prefix, label in LABELS.items():
                if re.match(re.escape(prefix)+r'(?=$|[^A-Z])',item):
                    item = label + ' ' + item
                    break
            rows.setdefault((code,no),['KYMCO',no,item,model,'日本光陽',url+f'#page={page}'])
    print(code,sum(k[0]==code for k in rows))
print(len(rows),'rows',len({k[1] for k in rows}),'distinct numbers')
with open('three-kym.csv','w') as f:
    csv.writer(f,lineterminator='\n').writerows(rows.values())
