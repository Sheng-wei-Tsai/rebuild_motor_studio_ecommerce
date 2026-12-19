"""Build a read-only reference catalog. Run with python3 scripts/hfd-catalog.py."""
import csv
import json
import re
import sqlite3
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
out = root / "out"
out.mkdir(exist_ok=True)
SERIES = ["GP", "迪爵", "活力", "勁戰", "Jog", "Many", "雷霆"]
FIELDS = ["brand", "part_no", "item", "model", "source", "url"]


def read(name):
    with (root / "data" / name).open(encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


rows = read("hfd-parts.csv")
series_rows = read("hfd-series.csv")
gaps = read("hfd-parts-gaps.csv")
sources = {
    "三陽零件目錄": r"https://micasa-trading\.co\.jp/wp-content/uploads/2018/06/XPro-RV180-[A-Za-z%0-9]+\.pdf#page=\d+",
    "光陽原廠": r"https://www\.kymco\.com\.tw/(?:static/loveCar|public/accerssie)/oil/",
    "光陽手冊": r"https://www\.kymco\.com\.tw/storage/app/(?:uploads/public|media/_manuals)/[^?#]+\.pdf#page=\d+",
    "台鈴原廠": r"https://www\.suzukimotor\.com\.tw/images/download/manual/[^?#]+\.pdf#page=\d+",
    "三陽原廠": r"https://tw\.sym-global\.com/storage/system/product/[^?#]+\.pdf#page=\d+",
    "NCY": r"https://www\.ncy-motor\.com\.tw/cht/(?:kymco|sym|suzuki|yamaha|pgo|gogoro)-[a-z-]+/[\w-]+\.html",
    "台灣山葉": r"https://www\.yamaha-motor\.com\.tw/OfficalPartsWeb/PDF/[A-Z0-9]+\.pdf#page=\d+",
    "Webike": r"https://exp\.webike\.tw/(?:en/|index.php/zh-cn/)?sd/t\d+",
}
reference = read("hfd-overseas.csv")
markets = {
    "SYM": ("三陽零件目錄", r"https://scootertuub\.nl/motoren/Sym/sym%20(?:fiddle|orbit|mio)%20Parts%20List\.pdf#page=\d+"),
    "KYMCO": ("日本光陽", r"https://kymco\.jp/files/parts_catalog_pdf/(?:125cc_CLASSIC|125cc_NEW|100_110cc)/[A-Z0-9]+\.pdf#page=\d+"),
    "SUZUKI": ("Suzuki 泰國", r"https://www\.suzukismb\.com/images/spareparts_book_pdf/[\w%.-]+\.pdf#page=\d+"),
}
seen = set()
for row in reference:
    label, pattern = markets[row["brand"]]
    key = (row["brand"], row["model"], row["part_no"])
    if (key in seen or row["source"] != label or not re.fullmatch(pattern, row["url"])
            or not row["model"].startswith("海外版 ") or not re.fullmatch(r"[A-Z0-9-]+",row["part_no"])
            or list(row) != FIELDS or any(not v or re.search('[,"\\n]',v) for v in row.values())):
        raise ValueError(row)
    seen.add(key)
print("overseas references", len(seen))
for row in rows:
    if row["model"].startswith("海外版"):
        raise ValueError(row)
    if any("," in v or chr(34) in v or "\n" in v for v in row.values()) or list(row) != FIELDS or not all(row.values()) or row["source"] not in sources:
        raise ValueError(row)
    if not re.fullmatch(sources[row["source"]], row["url"]):
        raise ValueError(row)
    if not re.fullmatch(r"[A-Za-z0-9]+(?:[.*-][A-Za-z0-9]+)*", row["part_no"]):
        raise ValueError(row)
    if row["source"] == "台灣山葉" and "/" + row["model"].split()[-1] + ".pdf#" not in row["url"]:
        raise ValueError(("model code must match catalog PDF", row))
models = {(r["brand"], r["model"]) for r in rows}
series_of = {}
for s in series_rows:
    if s["series"] not in SERIES or (s["brand"], s["model"]) not in models or not s["evidence_url"].startswith("https://"):
        raise ValueError(("bad series mapping", s))
    if series_of.setdefault((s["brand"], s["model"]), s["series"]) != s["series"]:
        raise ValueError(("model in two series", s))
for g in gaps:
    if g["series"] not in SERIES or g["status"] not in ("缺口", "部分") or not g["reason"] or "https://" not in g["checked"]:
        raise ValueError(("bad gap row", g))
for name in SERIES:
    mapped = any(s["series"] == name for s in series_rows)
    if not mapped and not any(g["series"] == name for g in gaps):
        raise ValueError(("series neither covered nor listed as gap", name))
    if not mapped and any(g["series"] == name and g["status"] == "部分" for g in gaps):
        raise ValueError(("partial series without mapped rows", name))
for row in rows:
    row["series"] = series_of.get((row["brand"], row["model"]), "")

db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE evidence(brand TEXT, part_no TEXT, item TEXT, model TEXT, source TEXT, url TEXT,
 PRIMARY KEY(brand,part_no,model,item,url)) WITHOUT ROWID;
CREATE INDEX by_model ON evidence(model,brand);
CREATE TABLE series(series TEXT, brand TEXT, model TEXT, basis TEXT, evidence_url TEXT, PRIMARY KEY(brand,model));
CREATE TABLE gaps(series TEXT, brand TEXT, scope TEXT, status TEXT, reason TEXT, checked TEXT);
CREATE VIEW parts AS SELECT DISTINCT brand, part_no,
 'HFD-'||brand||'-'||part_no AS reference_id FROM evidence;
CREATE VIEW fitments AS SELECT DISTINCT brand,part_no,model FROM evidence;
""")
db.executemany("INSERT INTO evidence VALUES (:brand,:part_no,:item,:model,:source,:url)", rows)
db.executemany("INSERT INTO series VALUES (:series,:brand,:model,:basis,:evidence_url)", series_rows)
db.executemany("INSERT INTO gaps VALUES (:series,:brand,:scope,:status,:reason,:checked)", gaps)
db.commit()
for table in ["parts", "fitments", "evidence", "series", "gaps"]:
    print(table, db.execute("SELECT count(*) FROM "+table).fetchone()[0])
print(db.execute("SELECT brand,count(*) FROM parts GROUP BY brand").fetchall())
print("seven-series", db.execute("SELECT s.series,count(DISTINCT e.part_no) FROM series s JOIN evidence e USING(brand,model) GROUP BY s.series").fetchall())
print("gaps", [(g["series"], g["status"]) for g in gaps])
with sqlite3.connect(out / "hfd-reference.sqlite") as disk:
    db.backup(disk)
    print("integrity_check", disk.execute("PRAGMA integrity_check").fetchone()[0])

page = r"""<!doctype html><html lang="zh-Hant"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>好發達車業｜速克達材料索引</title>
<style>
*{box-sizing:border-box}body{margin:auto;max-width:1120px;padding:5vw 4vw;background:#f4f5f0;color:#152f33;font:16px/1.6 system-ui}
header{border-top:5px solid #154544;padding-top:14px;font-weight:bold;letter-spacing:.1em}
h1{margin:.4em 0;font-size:clamp(28px,4vw,43px)}p,small{color:#526664}nav,.tools,footer{display:flex;gap:8px;flex-wrap:wrap;margin:18px 0;align-items:center}
button,select,input{background:white;border:1px solid #b6c9c3;border-radius:8px;color:inherit;font:inherit;padding:10px;min-width:0}
button{cursor:pointer}button[aria-pressed=true]{background:#114d49;color:white}button:disabled{opacity:.45}
input{flex:2 1 300px}select{flex:1 1 135px}article{background:white;border-bottom:1px solid #dde5e1;padding:15px;display:grid;grid-template-columns:1.3fr 1fr 1.25fr;gap:8px;align-items:center}
b{overflow-wrap:anywhere;font:700 17px monospace}small{display:block}a{color:#11635f;margin-right:10px;display:inline-block}footer{justify-content:center}
#total{margin-bottom:10px;font-weight:bold}@media(max-width:650px){input{flex-basis:100%}article{grid-template-columns:1fr 1fr}article div:last-child{grid-column:1/-1}button,select{font-size:14px;padding:9px}b{font-size:15px}}
</style>
<header>好發達車業　/　材料管理</header><h1>速克達材料索引</h1>
<p>2026.12.18　依原廠手冊與供應商目錄整理。點車型可查來源，訂料前請核對年式、車身型式及替代料號。本表為參考目錄；實際庫存請用 scripts/hfd-stock.py。</p>
<nav></nav><div class="tools"><input type="search" aria-label="搜尋" placeholder="輸入料號、品名或車型"><select aria-label="車型" id="model"></select><select aria-label="來源" id="source"><option value="">全部來源</option><option value="台灣山葉">山葉原廠手冊</option><option value="光陽原廠">光陽原廠油品</option><option>三陽原廠</option><option>三陽零件目錄</option><option>光陽手冊</option><option>台鈴原廠</option><option>NCY</option><option value="Webike">Webike</option></select><select aria-label="車系" id="series"><option value="">全部車系</option></select></div>
<p id="gap" hidden></p>
<div id="total" aria-live="polite"></div><main></main>
<footer><button id="prev">上一頁</button><span></span><button id="next">下一頁</button></footer>
<script>
const rows=DATA, gaps=GAPS, $=s=>document.querySelector(s), model=$('#model'), source=$('#source'), series=$('#series')
for(const v of ['GP','迪爵','活力','勁戰','Jog','Many','雷霆'])series.add(new Option(v,v))
const brands={'':'全部',SYM:'三陽',KYMCO:'光陽',YAMAHA:'山葉',SUZUKI:'台鈴'}
let brand='', index=0
function add(parent,tag,label){
 const el=document.createElement(tag);el.textContent=label;parent.append(el);return el
}
for(const [key,name] of Object.entries(brands)){
 const count=new Set(rows.filter(r=>!key||r.brand===key).map(r=>r.brand+r.part_no)).size
 const button=add($('nav'),'button',name+' '+count)
 button.value=key;button.onclick=()=>{brand=key;resetModels()}
}
function resetModels(){
 model.replaceChildren(new Option('全部車型',''))
 for(const v of [...new Set(rows.filter(r=>!brand||r.brand===brand).map(r=>r.model))].sort())model.add(new Option(v,v))
 for(const b of $('nav').children)b.setAttribute('aria-pressed',b.value===brand)
 index=0;render()
}
const norm=s=>s.normalize('NFKC').toUpperCase().replace(/[-\s]/g,'')
function render(){
 const groups=new Map(), terms=$('input').value.trim().split(/\s+/).map(norm)
 for(const r of rows){
  if(brand&&brand!==r.brand||model.value&&model.value!==r.model||source.value&&source.value!==r.source||series.value&&series.value!==r.series)continue
  const text=norm([r.brand,brands[r.brand],r.series,r.model,r.item,r.part_no].join('|'))
  if(!terms.every(t=>text.includes(t)))continue
  const key=r.brand+r.part_no
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(r)
 }
 const gap=gaps.filter(g=>g.series===series.value)
 $('#gap').hidden=!gap.length
 $('#gap').textContent=gap.map(g=>'【'+g.status+'】'+g.scope+'：'+g.reason).join(' ')
 const main=$('main');main.replaceChildren()
 $('#total').textContent=groups.size?groups.size+' 筆料號':'查無資料，請調整篩選條件'
 for(const list of [...groups.values()].slice(index*20,index*20+20)){
  const r=list[0], card=add(main,'article',''), first=add(card,'div','')
  add(first,'small',r.brand+' · '+[...new Set(list.map(x=>x.source))].join(' / '));add(first,'b',r.part_no)
  add(card,'div',[...new Set(list.map(x=>x.item))].join(' / '))
  const links=add(card,'div','')
  for(const x of new Map(list.map(x=>[x.model+x.url,x])).values()){
   const a=add(links,'a',x.model+(x.url.includes('#')?' p.'+x.url.split('=')[1]:' ↗'))
   a.href=x.url;a.target='_blank';a.rel='noreferrer'
  }
 }
 $('footer span').textContent=(groups.size?index+1:0)+' / '+Math.ceil(groups.size/20)
 $('#prev').disabled=!index;$('#next').disabled=(index+1)*20>=groups.size
}
for(const el of [$('input'),model,source,series])el.oninput=()=>{index=0;render()}
for(const [id,delta] of [['#prev',-1],['#next',1]])$(id).onclick=()=>{index+=delta;render();$('nav').scrollIntoView()}
resetModels()
</script></html>"""
safe = lambda v: json.dumps(v, ensure_ascii=False).replace("<", r"\u003c")
(out / "hfd.html").write_text(page.replace("GAPS", safe(gaps)).replace("DATA", safe(rows)), encoding="utf-8")

if "--test" in sys.argv:
    (root / "screenshots").mkdir(exist_ok=True)
    subprocess.run(["node", "-"], cwd=root, check=True, text=True, input=r"""
const assert=require('assert/strict')
;(async()=>{const b=await require('@playwright/test').chromium.launch()
try{
for(const width of [390,1440]){
const p=await b.newPage({viewport:{width,height:900}})
await p.goto('file://'+process.cwd()+'/out/hfd.html')
const count=async n=>assert.equal(await p.locator('#total').innerText(),n+' 筆料號')
assert(await p.evaluate(()=>[...document.querySelectorAll("select")].every(s=>s.offsetWidth>=130)))
await count(2247)
await p.click('#next');assert.match(await p.locator('footer span').innerText(),/^2 /)
await p.fill('input','4c6e764100');await count(1);assert.deepEqual(
  await p.locator('article a').evaluateAll(links=>links.map(a=>a.href.split('/').pop()).sort()),
  ['1CJ1.pdf#page=17','1MS1.pdf#page=18','1MS2.pdf#page=18','1MS3.pdf#page=18','4C64.pdf#page=17'])
await p.fill('input','皮帶')
await p.getByText('三陽 779').click()
await p.selectOption('#model','JET SL+');await count(1)
assert.equal(await p.locator('article b').innerText(),'23100-FAD-000')
await p.getByText('全部 2247').click()
await p.fill('input','')
await p.selectOption('#series','勁戰');await count(863)
assert(await p.locator('#gap').isVisible())
await p.fill('input','2JS-E7641-10');await count(1)
assert.deepEqual(await p.locator('article a').allInnerTexts(),['NXC125RA 2UB3 p.18','NXC125SA B2J3 p.18'])
await p.fill('input','')
for(const [name,no] of Object.entries({'GP':'08401-08-2','迪爵':'23010-GCA-000','活力':'XILLA-260128-26-WH','Jog':'BCV-E111F-00','Many':'08401-08-2','雷霆':'SP-XILLA-20241107-6516'})){
 await p.selectOption('#series',name);await count({GP:27,迪爵:27,活力:6,Jog:1,Many:53,雷霆:47}[name])
 await p.fill('input',no);await count(1)
 assert.equal(await p.locator('article b').innerText(),no)
 await p.fill('input','')
 assert.match(await p.locator('#gap').innerText(),/部分/)
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
}
await p.selectOption('#series','勁戰')
await p.fill('input','4C6-E7641-00')
await p.evaluate(()=>scrollTo(0,0))
await p.screenshot({path:width===390?'screenshots/hfd-catalog-390.png':'screenshots/hfd-catalog-1440.png'})
console.log(width,'search, paging, fitments, brand, model, overflow OK')
}}finally{await b.close()}})()
""")
