"""Extract historic SYM parts from published parts books, not current prices.
Requires curl and Poppler pdftotext. Output is a review CSV, no inventory writes.
Keep overseas variants separate. Verify colors and effective dates before ordering.
"""
import subprocess,csv,re,unicodedata
from pathlib import Path
from urllib.parse import quote
base='https://scootertuub.nl/motoren/Sym/sym%20{}%20Parts%20List.pdf'
books=[
('three-sym','高手 RV180 LA18W（2003 目錄）','LA18W','https://micasa-trading.co.jp/wp-content/uploads/2018/06/'+quote('XPro-RV180-高手RV180LA18W零件目錄.pdf')),
('three-sym-f','海外版 FIDDLE 50 AW05W-6（2008 目錄）','AW05W-6',base.format('fiddle')),
('three-sym-orbit','海外版 ORBIT 50 AV05W-D（2007 目錄）','AV05W-D',base.format('orbit')),
('three-sym-mio','海外版 MIO 50 HU05W-6（2005 目錄）','HU05W-6',base.format('mio'))]
labels=[('WEIGHT ROLLER','普利珠'),('DRIVE BELT','傳動皮帶'),('CLUTCH WEIGHT','離合器蹄片'),('BRAKE PAD','煞車來令片'),('BRAKE SHOE','煞車蹄片'),('OIL SEAL','油封'),('AIR/C ELEMENT','空濾'),('AIR/C. ELEMENT','空濾'),('PLUG CR','火星塞'),('O-RING','O形環'),('GASKET','墊片'),('BEARING','軸承'),('DRIVE FACE','普利盤'),('CLUTCH','離合器'),('CAM CHAIN','凸輪鏈條'),('FUEL FILTER','汽油濾芯'),('OIL FILTER','機油濾芯')]
def extract(file,model,code,url):
    pdf=Path(file+'.pdf')
    if not pdf.exists():subprocess.run(['curl','-fsSL',url,'-o',str(pdf)],check=True)
    pages=subprocess.check_output(['pdftotext','-layout',str(pdf),'-']).decode().split('\f')
    seen=set()
    for num,page in enumerate(pages,1):
        if code not in page or ('PARTS NUMBER' not in page and code!='LA18W'):continue
        for line in page.splitlines():
            line=unicodedata.normalize('NFKC',line)
            if code=='LA18W':
                m=re.match(r'^\s*\d+\s+([A-Z0-9-]{6,})\s+(?:[\d,]+\s+)?\d+\s+([^\s]+(?: [^\s]+)*)',line)
            else:
                m=re.match(r'^\s*\d+(?:-\d+)?\s+([A-Z0-9-]{6,})\s{2,}(?!N/A)(\S.*?)\s{2,}\d+\s*$',line)
            if not m:continue
            part,name=m.groups()
            # Conflicting length descriptions in this edition. Exclude pending review.
            if code=="LA18W" and part in {"96001-06022-08","96001-06012-08"}:continue
            if not re.fullmatch(r'[A-Z0-9]+(?:-[A-Z0-9]+)*',part) or part in seen:continue
            if code=='LA18W' and not re.search('[一-龥]',name):continue
            if 'N/A' in name or '  ' in name:continue
            name=name.replace(',','，').replace('"','″')
            for term,cn in labels:
                if term in name:
                    name=cn+' '+name
                    break
            if '配重滾子' in name:name='普利珠 '+name
            if '空氣濾清蕊' in name:name='空濾 '+name
            seen.add(part)
            yield ['SYM',part,name,model,'三陽零件目錄',url+'#page='+str(num)]
with open('three-sym.csv','w') as f:
    for book in books:
        rows=list(extract(*book))
        print(book[1],len(rows))
        csv.writer(f,lineterminator='\n').writerows(rows)
