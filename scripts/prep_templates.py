import docx, copy, sys
def uniq(row):
    out=[]
    for c in row.cells:
        if not out or out[-1]._tc is not c._tc: out.append(c)
    return out
from docx.shared import Pt
def setcell(c, tag):
    p=c.paragraphs[0]
    for r in list(p.runs): r._r.getparent().remove(r._r)
    r=p.add_run(tag); r.font.size=Pt(10)
def append(c, tag):
    p=c.add_paragraph(); r=p.add_run(tag); r.bold=False
def para_append(c, needle, tag):
    for p in c.paragraphs:
        if needle in p.text:
            p.add_run(' '+tag); return True
    return False

# F701-037
d=docx.Document('conv/bd971c44-F701-037_03_0.docx')
t0,t1=d.tables[0],d.tables[1]
r0=uniq(t0.rows[0]); print('t0r0',len(r0))
setcell(r0[1],'{lab}')
r1=uniq(t0.rows[1]); print('t0r1',len(r1))
append(r1[0],'{metotAdi} ({metotTip})'); append(r1[1],'{metotNo}'); append(r1[2],'{metotRev}')
for i in range(1,13):
    u=uniq(t1.rows[i]); assert len(u)==3,(i,len(u))
    setcell(u[1],'{y%d}'%i); setcell(u[2],'{d%d}'%i)
u=uniq(t1.rows[14]); setcell(u[0],'{notlar}')
u=uniq(t1.rows[15]); print('r15',[x.text[:20] for x in u])
setcell(u[1],'{denetci}'); setcell(u[3],'{tarih}')
d.save('/home/claude/app/public/templates/F701-037.docx')

# F701-056
d=docx.Document('conv/5f5e11cb-F701-056_03_0.docx')
T=d.tables
u=uniq(T[1].rows[0]); assert para_append(u[0],'Kuruluşun Adı','{kurulus}')
u=uniq(T[1].rows[1]); append(u[0],'{tarih}'); append(u[1],'{denetimNo}')
u=uniq(T[2].rows[0]); append(u[0],'{muayeneYeri}')
u=uniq(T[3].rows[2]); print('t3r2',len(u))
setcell(u[0],'{alan}'); setcell(u[1],'{kg}'); setcell(u[2],'{enspektor}'); setcell(u[3],'{standartlar}')
u=uniq(T[3].rows[3]); setcell(u[1],'☐')
for i in range(1,16):
    u=uniq(T[4].rows[i]); assert len(u)==4,(i,len(u))
    setcell(u[2],'{d%d}'%i); setcell(u[3],'{y%d}'%i)
u=uniq(T[4].rows[16]); print('genel',len(u),[x.text[:15] for x in u])
setcell(u[-1],'{genel}')
u=uniq(T[5].rows[0])
print(para_append(u[1],'Adı Soyadı','{tu}'), para_append(u[1],'Tarih','{tarihImza}'))
print(para_append(u[2],'Adı Soyadı','{el}'), para_append(u[2],'Tarih','{tarihImza}'))
d.save('/home/claude/app/public/templates/F701-056.docx')
