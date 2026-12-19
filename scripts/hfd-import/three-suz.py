"""Run python3 three-suz.py >three-suz.csv. Requires curl and pdftotext.
Thai catalogs only. Address uses an embedded glyph offset, decoded only on
part list pages. Preserve physical PDF page and first occurrence per model.
"""
import subprocess as sp,re,csv,sys
base='https://www.suzukismb.com/images/spareparts_book_pdf/'
def pages(name):
    b=sp.check_output(['curl','-fsSL','--max-time','40',base+name+'.pdf'])
    return sp.check_output(['pdftotext','-layout','-','-'],input=b,stderr=sp.DEVNULL).decode().split('\f')
books={'Address%20110_2018':'海外版 泰國 ADDRESS 110 UK110NE-R 2018','Suzuki-Burgman-200':'海外版 泰國 BURGMAN 200 ABS UH200A-L 2014'}
def read(name):
    seen={}
    for i,page in enumerate(pages(name),1):
        if name.startswith('Address') and '3$57' in page:
            page=''.join(chr(ord(c)+29) if 3<=ord(c)<=61 and c not in '\n\r\f ' else c for c in page)
        if not re.search('PART +NO',page) or 'DESCRIPTION' not in page:continue
        for line in page.split('\n'):
            m=re.search(r'\b(\d[A-Z0-9]{4}-[A-Z0-9]{5}-[A-Z0-9]{3}) +([. A-Z0-9/(),&:=+\-\'"]+)',line)
            if not m:continue
            no,item=m.groups()
            item=re.split('   +',item.strip())[0].lstrip('. ').rstrip(' .').replace(',','，').replace('"','″')
            if not re.search('[A-Z]{2}',item) or not re.match('[A-Z]',item):continue
            if name.startswith('Suzuki-Burgman'):
                item=re.sub(r'(?<=\)) .+$','',item)
            for key,title in [('SPARK PLUG','火星塞'),('OIL SEAL','油封'),('V-BELT','傳動皮帶'),('V BELT','傳動皮帶'),('BATTERY ASSY','電瓶'),('FILTER ASSY， AIR CLEANER','空濾'),('FILTER， ENG','機油濾芯'),('FILTER， FUEL','燃油濾芯'),('FILTER， BELT','傳動濾芯'),('PAD SET','煞車來令片'),('SHOE SET， REAR BRAKE','後煞車皮'),('TIRE，','輪胎'),('CHAIN， CAMSHAFT','正時鏈條'),('CLUTCH ASSY','離合器'),('BEARING','軸承'),('GASKET','墊片'),('O RING','O形環')]:
                if item.startswith(key):
                    item=title+' '+item
                    break
            seen.setdefault(no,('SUZUKI',no,item,books[name],'Suzuki 泰國',base+name+'.pdf#page='+str(i)))
    print(name,len(seen),file=sys.stderr)
    return list(seen.values())
if __name__=='__main__':
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(2) as pool:
        records=sum(pool.map(read,books),[])
    print(len(set(r[1] for r in records)),file=sys.stderr)
    csv.writer(sys.stdout,lineterminator='\n').writerows(records)
