import pathlib
ROOT=pathlib.Path(__file__).resolve().parent.parent
T=str(ROOT/'tools')
M=str(ROOT/'master')
import re
s=open(M+'/teachers.html').read()
main=open(T+'/placement_main.html').read()
bank=open(T+'/placement_bank.js').read()
eng=open(T+'/placement_engine.js').read()
s=s.replace('<title>Teach with us | ESL American Stylee</title>','<title>Placement test | ESL American Stylee</title>')
s=re.sub(r'<meta name="claude:search" content="[^"]*">','<meta name="claude:search" content="Free adaptive English placement test from A1 to C2: grammar and vocabulary, reading, listening and a writing and speaking sample, with a CEFR result and a next step.">',s)
s=re.sub(r'<meta name="description" content="[^"]*">','<meta name="description" content="Free English placement test from ESL American Stylee. About ten minutes, adaptive from A1 to C2, covering grammar, vocabulary, reading, listening, writing and speaking.">',s)
s=s.replace('https://eslamericanstylee.com/teachers.html">','https://eslamericanstylee.com/placement.html">',1)
css='''.pt-sec{padding:8px 0 56px}
.pt-card{background:#fff;border:1px solid var(--line);border-radius:18px;box-shadow:0 14px 40px rgba(20,41,75,.10);padding:26px clamp(18px,4vw,36px);max-width:760px;scroll-margin-top:90px}
.pt-parts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:18px}
@media (max-width:620px){.pt-parts{grid-template-columns:repeat(2,minmax(0,1fr))}}
.pt-parts div{background:#FFF8F0;border:1px solid var(--line);border-radius:12px;padding:12px;display:flex;gap:10px;align-items:center;font-weight:700;font-size:14.5px;line-height:1.25}
.pt-parts b{flex:none;width:30px;height:30px;border-radius:50%;background:#14294B;color:#FFF8F0;display:grid;place-items:center;font-size:14px}
.pt-lead{margin:0 0 12px}
.pt-tips{margin:0 0 6px;padding-left:20px}
.pt-tips li{margin:4px 0}
.pt-inter{text-align:center;padding:18px 0 8px}
.pt-inter p{max-width:34em;margin:0 auto 20px}
.pt-step{display:inline-grid;place-items:center;width:52px;height:52px;border-radius:50%;background:#14294B;color:#FFF8F0;font-weight:800;font-size:22px;margin-bottom:12px}
.pt-l{display:block;font-weight:700;font-size:14.5px;margin:14px 0 6px}
.pt-card select,.pt-card input,.pt-card textarea{width:100%;font:inherit;font-size:16px;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:#FFF8F0;color:#14294B;box-sizing:border-box}
.pt-card textarea{resize:vertical;margin-top:4px}
.pt-go{margin-top:20px}
.pt-small{color:var(--muted);font-size:13.5px;margin:14px 0 0}
.pt-top{display:flex;justify-content:space-between;gap:12px;font-size:13.5px;font-weight:700;color:var(--muted);flex-wrap:wrap}
.pt-bar{height:8px;background:#EEE3D6;border-radius:999px;overflow:hidden;margin:8px 0 20px}
.pt-bar i{display:block;height:100%;width:0;background:var(--teal);border-radius:999px;transition:width .3s}
.pt-k{margin:0 0 6px;font-size:13px;font-weight:800;text-transform:uppercase;letter-spacing:.06em;color:var(--teal)}
.pt-q{font-size:clamp(19px,2.6vw,23px);font-weight:700;line-height:1.35;margin:0 0 16px}
.pt-gap{color:#E4452E;letter-spacing:.05em}
.pt-opts{display:grid;gap:10px}
.pt-o{text-align:left;font:inherit;font-size:16.5px;padding:14px 16px;min-height:52px;border:1.5px solid var(--line);border-radius:12px;background:#FFF8F0;color:#14294B;cursor:pointer}
.pt-o:focus{outline:none}
@media (hover:hover){.pt-o:hover{border-color:#14294B;background:#fff}}
.pt-o:focus-visible{border-color:#14294B;background:#fff;box-shadow:0 0 0 3px rgba(20,41,75,.18)}
.pt-idk{color:var(--muted);font-size:15px;background:#fff;border-style:dashed}
.pt-text{background:#FFF8F0;border-left:4px solid #14294B;border-radius:8px;padding:14px 16px;margin:0 0 16px;line-height:1.6}
.pt-listen{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin:0 0 18px;font-size:14px;color:var(--muted)}
.pt-rec{margin:16px 0 0;padding:14px 16px;border:1px dashed var(--line);border-radius:12px}
.pt-rec p{margin:0 0 10px}
.pt-rec audio{display:block;margin-top:10px;width:100%}
.pt-rec audio[hidden]{display:none}
@media (max-width:520px){.pt-res{flex-direction:column;align-items:flex-start;gap:12px}.pt-big{width:80px;height:80px;font-size:34px}}
.pt-res{display:flex;gap:18px;align-items:center;margin:4px 0 18px}
.pt-big{flex:none;width:96px;height:96px;border-radius:20px;background:#14294B;color:#FFF8F0;display:grid;place-items:center;font-family:var(--fh);font-weight:800;font-size:40px}
.pt-res b{font-size:20px}
.pt-res p{margin:4px 0 0}
.pt-skills{display:grid;gap:10px;margin:0 0 22px}
.pt-sk{display:grid;grid-template-columns:170px 1fr 34px;gap:12px;align-items:center;font-size:14.5px}
@media (max-width:520px){.pt-sk{grid-template-columns:1fr 34px}.pt-sk .pt-skbar{grid-column:1/-1;grid-row:2}}
.pt-skbar{height:10px;background:#EEE3D6;border-radius:999px;overflow:hidden}
.pt-skbar i{display:block;height:100%;background:var(--teal);border-radius:999px}
.pt-next,.pt-send{border-top:1px solid var(--line);padding-top:18px;margin-top:18px}
.pt-next h3,.pt-send h3{margin:0 0 6px}
.pt-btns{display:flex;gap:10px;flex-wrap:wrap;margin-top:12px}
.pt-send button{margin-top:16px}
.pt-out{margin-top:10px;font-size:14.5px}
.pt-wc{margin:6px 0 0;font-size:13.5px;color:var(--muted)}
.pt-wc.ok{color:#1D6B3A;font-weight:700}
.pt-cant{margin:12px 0 0;font-size:14px;color:var(--muted)}
.pt-cant input{width:auto;margin-right:6px;vertical-align:middle}
.pt-pend b{font-size:12.5px;color:var(--muted);white-space:nowrap}
.pt-sk.pt-pend{grid-template-columns:170px 1fr 92px}
@media (max-width:520px){.pt-sk.pt-pend{grid-template-columns:1fr 92px}}
#ptNeed{color:#B23A22;font-weight:700}
.pt-h{margin:0 0 8px;font-size:clamp(24px,3.4vw,30px)}
.pt-keep{display:flex;gap:10px;flex-wrap:wrap;margin:4px 0 0}
.pt-print-head{display:none}
@media print{header,.side,footer,#fontpick,.pagehead,.pt-keep,.pt-btns,.pt-small,#psOut{display:none!important}.layout,.content{display:block!important}.pt-card{box-shadow:none;border:0;padding:0}.pt-print-head{display:flex;justify-content:space-between;align-items:center;gap:16px;font-weight:800;font-size:16px;margin-bottom:14px;border-bottom:1px solid #ddd;padding-bottom:10px}.pt-print-head small{font-weight:500}.pt-plogo{width:120px;height:70px;order:2;flex:none}.pt-big,.pt-skbar i,.pt-skbar{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
'''
s=s.replace('</style>\n<link','</style>\n<link',1)
i=s.index('</style>',s.index('<style id="site-2026-12">'))
s=s[:i]+css+s[i:]
a=s.index('<main id="top">')+len('<main id="top">'); b=s.index('</main>')
s=s[:a]+'\n'+main+s[b:]
# remove teacher form script
a=s.index("<script>\n(function(){\n  var f=document.getElementById('applyForm')"); b=s.index('</script>',a)+len('</script>')
s=s[:a]+'<script>\n'+bank+'</script>\n<script>\n'+eng+'</script>'+s[b:]
s=s.replace('<a class="sb active" href="teachers.html">','<a class="sb" href="teachers.html">')
open(M+'/placement.html','w').write(s)
# unlock sidebar on all pages
import glob
lock='<button class="sb locked" type="button" aria-disabled="true"><span class="t">Placement test <span class="soon">Soon</span></span><span class="i">Find your level in minutes</span></button>'
for p in glob.glob(M+'/*.html'):
    t=open(p).read()
    if lock in t:
        act=' active' if p.endswith('placement.html') else ''
        t=t.replace(lock,'<a class="sb'+act+'" href="placement.html"><span class="t">Placement test <span class="soon" style="background:#1D6B3A;color:#fff">New</span></span><span class="i">Find your level in minutes</span></a>')
        open(p,'w').write(t)
