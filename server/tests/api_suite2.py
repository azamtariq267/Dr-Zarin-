"""Files, profile pictures, media library, gallery, slider, site CMS, AI enhance, admin role. Run after api_suite.py on the same seeded DB."""
import json, urllib.request, urllib.error, urllib.parse, io, zlib, struct, datetime, subprocess, uuid, os
API="http://localhost:5000/api"; ORIGIN="http://localhost:5000"
def req(method,path,body=None,token=None,raw=False,headers=None):
    h={**({"Authorization":"Bearer "+token} if token else {}),**(headers or {})}
    data=None
    if body is not None and not isinstance(body,(bytes,)): data=json.dumps(body).encode(); h["Content-Type"]="application/json"
    elif isinstance(body,bytes): data=body
    r=urllib.request.Request((path if path.startswith("http") else API+path),data=data,method=method,headers=h)
    try:
        with urllib.request.urlopen(r) as x:
            b=x.read(); return x.status,(b if raw else (json.loads(b) if b else {})),dict(x.headers)
    except urllib.error.HTTPError as e:
        b=e.read()
        try: return e.code,(b if raw else json.loads(b)),dict(e.headers)
        except Exception: return e.code,b,dict(e.headers)
def call(m,p,b=None,t=None): s,d,_=req(m,p,b,t); return s,d
def multipart(path,fields,fname,content,ctype="application/octet-stream",token=None,field="file"):
    bd="----"+uuid.uuid4().hex; out=io.BytesIO()
    for k,v in fields.items(): out.write(f'--{bd}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
    out.write(f'--{bd}\r\nContent-Disposition: form-data; name="{field}"; filename="{fname}"\r\nContent-Type: {ctype}\r\n\r\n'.encode()); out.write(content); out.write(f'\r\n--{bd}--\r\n'.encode())
    s,d,_=req("POST",path,out.getvalue(),token,headers={"Content-Type":f"multipart/form-data; boundary={bd}"}); return s,d
def png(color=(200,30,30),size=8):
    raw=b"".join(b"\x00"+bytes(color)*size for _ in range(size))
    def ch(t,d): c=struct.pack(">I",len(d))+t+d; return c+struct.pack(">I",zlib.crc32(t+d)&0xffffffff)
    return b"\x89PNG\r\n\x1a\n"+ch(b"IHDR",struct.pack(">IIBBBBB",size,size,8,2,0,0,0))+ch(b"IDAT",zlib.compress(raw))+ch(b"IEND",b"")
JPG=bytes.fromhex("ffd8ffe000104a46494600010100000100010000ffdb004300")+b"\x08"*64+bytes.fromhex("ffd9")
MP4=b"\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom"+b"\x00"*200
PDF=b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"
fails=[]; total=0
def ok(n,c):
    global total; total+=1
    if not c: fails.append(n)
    print(("PASS " if c else "FAIL ")+n)
login=lambda e,p,r: call("POST","/auth/login",{"identifier":e,"password":p,"role":r})
tok={}
for role,e,p in [("doctor","doctor@zarincare.pk","Doctor@123"),("patient","patient@zarincare.pk","Patient@123"),("trainee","trainee@zarincare.pk","Trainee@123"),("admin","admin@zarincare.pk","Admin@12345")]:
    s,l=login(e,p,role); tok[role]=l.get("token"); ok(f"{role} demo login",s==200 and bool(tok[role]))
D,P,T,A=tok["doctor"],tok["patient"],tok["trainee"],tok["admin"]
now=datetime.datetime.now()

# ---------- password policy ----------
s,_=call("POST","/auth/register/patient",{"name":"Weak Pw","email":"weak@example.com","phone":"0301 5550001","password":"Password1"}); ok("password without special character rejected",s==400)
s,_=call("POST","/auth/register/patient",{"name":"Weak Pw","email":"weak@example.com","phone":"0301 5550001","password":"password1!"}); ok("password without uppercase rejected",s==400)
s,_=call("POST","/auth/register/patient",{"name":"Strong Pw","email":"strong@example.com","phone":"0301 5550002","password":"Str0ng#Pass"}); ok("password meeting full policy accepted",s==201)

# ---------- admin role ----------
s,o=call("GET","/admin/overview",None,A); ok("admin overview works for admin",s==200 and "users" in o)
ok("doctor cannot open admin overview",call("GET","/admin/overview",None,D)[0]==403)
ok("patient cannot open admin overview",call("GET","/admin/overview",None,P)[0]==403)
ok("admin cannot call doctor-only clinical API",call("GET","/doctor/appointments",None,A)[0]==403)
ok("admin can list trainees for approval",call("GET","/doctor/trainees",None,A)[0]==200)

# ---------- profile pictures: all four roles ----------
urls={}
for role in ("patient","doctor","trainee","admin"):
    s,u=multipart("/me/photo",{},"me.png",png((50,80,200)),"image/png",tok[role]); urls[role]=u.get("photoUrl")
    ok(f"{role} uploads own profile picture",s==200 and bool(urls[role]))
    s,b,h=req("GET",ORIGIN+urls[role],raw=True); ok(f"{role} photo loads through signed link (image/png, nosniff)",s==200 and h.get("Content-Type","").startswith("image/png") and h.get("X-Content-Type-Options")=="nosniff" and b[:4]==b"\x89PNG")
fid=urls["patient"].split("/files/")[1].split("?")[0]
ok("raw file URL without signature is not public (404)",req("GET",f"{ORIGIN}/api/files/{fid}",raw=True)[0]==404)
ok("tampered signature rejected",req("GET",ORIGIN+urls["patient"][:-3]+"abc",raw=True)[0]==404)
exp_old=urls["patient"].replace("exp=","exp=1&x="); ok("expired/forged expiry rejected",req("GET",ORIGIN+exp_old,raw=True)[0]==404)
s,b,_=req("GET",f"{ORIGIN}/api/files/{fid}",token=T,raw=True); ok("signed-in user can view a profile picture",s==200)
s,_=multipart("/me/photo",{},"evil.png",b"MZ\x90\x00 not an image","image/png",P); ok("executable disguised as .png rejected",s==400)
s,_=multipart("/me/photo",{},"x.png",b"<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>","image/png",P); ok("SVG/script upload rejected",s==400)
s,_=multipart("/me/photo",{},"big.png",png()+b"\x00"*(5*1024*1024+10),"image/png",P); ok("profile picture over 5 MB rejected (413)",s==413)
s,_=multipart("/me/photo",{},"clip.mp4",MP4,"video/mp4",P); ok("video as profile picture rejected",s==400)
ok("anonymous cannot upload a profile picture",multipart("/me/photo",{},"a.png",png(),"image/png",None)[0]==401)
s,u2=multipart("/me/photo",{},"new.jpg",JPG,"image/jpeg",P); ok("patient replaces picture",s==200 and u2["photoUrl"]!=urls["patient"])
ok("old picture file is gone after replacement",req("GET",ORIGIN+urls["patient"],raw=True)[0]==404)
s,u3=req("DELETE","/me/photo",token=P)[:2]; ok("patient deletes picture -> default avatar",s==200 and u3["photoUrl"] is None)
ok("deleted picture no longer served",req("GET",ORIGIN+u2["photoUrl"],raw=True)[0]==404)
s,me=call("GET","/me",None,T); ok("trainee's own picture unaffected by patient's changes",me["photoUrl"].split("?")[0]==urls["trainee"].split("?")[0])
multipart("/me/photo",{},"p.png",png((9,9,9)),"image/png",P)
_,oa=call("GET","/doctor/appointments",None,D); ok("doctor's appointment list carries the patient's picture",any(a.get("patientPhotoUrl") for a in oa))
_,pa=call("GET","/patient/appointments",None,P); ok("patient's list carries the doctor's picture",any(a.get("doctorPhotoUrl") for a in pa))

# ---------- media library ----------
ok("patient cannot create categories",call("POST","/staff/media/categories",{"name":"X"},P)[0]==403)
ok("trainee cannot upload media",multipart("/staff/media",{"title":"x"},"a.png",png(),"image/png",T)[0]==403)
ok("anonymous cannot upload media",multipart("/staff/media",{"title":"x"},"a.png",png(),"image/png",None)[0]==401)
s,c1=call("POST","/staff/media/categories",{"name":"Robotic Surgery"},D); ok("staff creates a category",s==201)
ok("duplicate category rejected (409)",call("POST","/staff/media/categories",{"name":"Robotic Surgery"},A)[0]==409)
s,c2=call("POST","/staff/media/categories",{"name":"Training Classes"},A); ok("admin creates a category",s==201)
def up(title,color,vis,pub,feat,**kw):
    f={"title":title,"description":"d "+title,"altText":"alt "+title,"visibility":vis,"published":str(pub).lower(),"featured":str(feat).lower(),"categoryId":kw.pop("cat",c1["id"]),**kw}
    return multipart("/staff/media",f,"m.png",png(color),"image/png",D)
s,pubimg=up("Public featured",(10,200,10),"public",True,True); ok("upload published+featured public image",s==201 and pubimg["live"] and pubimg["type"]=="image")
s,privimg=up("Private featured",(200,200,10),"private",True,True); ok("upload private image marked featured",s==201)
s,trn=up("Trainees only",(10,10,200),"trainees",True,False); ok("upload trainees-only image",s==201)
s,draft=up("Draft public",(1,2,3),"public",False,True); ok("upload draft public image",s==201 and not draft["live"])
fut=(now+datetime.timedelta(days=3)).strftime("%Y-%m-%dT%H:%M"); past=(now-datetime.timedelta(days=3)).strftime("%Y-%m-%dT%H:%M")
s,sched=up("Scheduled future",(5,5,5),"public",True,True,publishFrom=fut); ok("future-scheduled item not live",s==201 and not sched["live"])
s,expd=up("Expired",(6,6,6),"public",True,True,publishTo=past); ok("expired item not live",s==201 and not expd["live"])
s,vid=multipart("/staff/media",{"title":"Surgery video","visibility":"public","published":"true","featured":"true","categoryId":c2["id"]},"v.mp4",MP4,"video/mp4",D); ok("upload mp4 video detected by content",s==201 and vid["type"]=="video")
s,doc=multipart("/staff/media",{"title":"Brochure","visibility":"public","published":"true"},"b.pdf",PDF,"application/pdf",D); ok("upload PDF document",s==201 and doc["type"]=="document")
ok("text file renamed .png rejected",multipart("/staff/media",{"title":"bad"},"bad.png",b"just text","image/png",D)[0]==400)
ok("html file rejected",multipart("/staff/media",{"title":"bad"},"x.html",b"<html><script>1</script></html>","text/html",D)[0]==400)

_,sl=call("GET","/slider"); st=[x["title"] for x in sl]
ok("slider shows only live, public, featured media",set(st)=={"Public featured","Surgery video"})
ok("private+featured NOT on slider",not any(x["title"]=="Private featured" for x in sl))
ok("draft/scheduled/expired not on slider",not any(x["title"] in ("Draft public","Scheduled future","Expired") for x in sl))
_,g=call("GET","/gallery"); gt=[x["title"] for x in g["items"]]
ok("public gallery = live public images/videos only (no documents)",set(gt)=={"Public featured","Surgery video"})
ok("slider and gallery use the same records (same ids)",{x["id"] for x in sl}=={x["id"] for x in g["items"]})
_,gtr=call("GET","/gallery",None,T); ok("trainee gallery also shows trainees-only item",{"Public featured","Surgery video","Trainees only"}=={x["title"] for x in gtr["items"]})
_,gd=call("GET","/gallery",None,D); ok("private items never appear in the public gallery even for staff",not any(x["title"]=="Private featured" for x in gd["items"]))
s,one_=call("GET",f"/gallery/{pubimg['id']}"); ok("deep link returns the exact item",s==200 and one_["id"]==pubimg["id"] and one_["description"]=="d Public featured")
ok("deep link to private item is 404",call("GET",f"/gallery/{privimg['id']}")[0]==404)
ok("deep link to trainees item 404 for anonymous, 200 for trainee",call("GET",f"/gallery/{trn['id']}")[0]==404 and call("GET",f"/gallery/{trn['id']}",None,T)[0]==200)
ok("deep link to draft item is 404",call("GET",f"/gallery/{draft['id']}")[0]==404)
s,b,h=req("GET",ORIGIN+pubimg["url"],raw=True); ok("public item file loads anonymously",s==200 and b[:4]==b"\x89PNG")
ok("private item file URL is not public",req("GET",ORIGIN+f"/api/files/{privimg['url'].split('/files/')[1].split('?')[0]}",raw=True)[0]==404)
_,staff_list=call("GET","/staff/media",None,D); pv=[x for x in staff_list if x["title"]=="Private featured"][0]
s,b,_=req("GET",ORIGIN+pv["url"],raw=True); ok("staff library gets a working signed link for private media",s==200)
ok("trainees item file blocked for anonymous",req("GET",ORIGIN+f"/api/files/{trn['url'].split('/files/')[1].split('?')[0]}",raw=True)[0]==404)
s,b,_=req("GET",f"{ORIGIN}/api/files/{trn['url'].split('/files/')[1].split('?')[0]}",token=T,raw=True); ok("trainee token can read trainees-only file",s==200)
s,b,_=req("GET",f"{ORIGIN}/api/files/{trn['url'].split('/files/')[1].split('?')[0]}",token=P,raw=True); ok("patient token cannot read trainees-only file",s==404)
s,b,h=req("GET",ORIGIN+sl[[x['title'] for x in sl].index('Surgery video')]["url"],raw=True,headers={"Range":"bytes=0-9"}); ok("video served with range support (206)",s==206 and len(b)==10)
_,gc=call("GET",f"/gallery?cat={c2['id']}"); ok("category filter",[x["title"] for x in gc["items"]]==["Surgery video"])
_,gq=call("GET","/gallery?q=featured"); ok("search filter",[x["title"] for x in gq["items"]]==["Public featured"])
_,gv=call("GET","/gallery?type=video"); ok("type filter",[x["title"] for x in gv["items"]]==["Surgery video"])
_,gp=call("GET","/gallery?limit=1&page=2"); ok("pagination",gp["pages"]==2 and gp["total"]==2 and len(gp["items"])==1)
_,cats=call("GET","/gallery/categories"); ok("gallery categories list only categories with visible items",{c["name"] for c in cats}=={"Robotic Surgery","Training Classes"})
s,_=call("PUT",f"/staff/media/{pubimg['id']}",{"featured":False},D); _,sl=call("GET","/slider")
ok("un-featuring removes it from slider",not any(x["id"]==pubimg["id"] for x in sl))
_,g=call("GET","/gallery"); ok("...but it stays in the gallery while published",any(x["id"]==pubimg["id"] for x in g["items"]))
call("PUT",f"/staff/media/{pubimg['id']}",{"featured":True},D)
s,_=call("PUT",f"/staff/media/{pubimg['id']}",{"published":False},D); _,g=call("GET","/gallery"); _,sl=call("GET","/slider")
ok("unpublishing removes it from gallery and slider",not any(x["id"]==pubimg["id"] for x in g["items"]) and not any(x["id"]==pubimg["id"] for x in sl))
ok("unpublished item's file is no longer public",req("GET",ORIGIN+pubimg["url"],raw=True)[0]==404)
call("PUT",f"/staff/media/{pubimg['id']}",{"published":True},D)
s,_=call("PUT",f"/staff/media/{privimg['id']}",{"visibility":"public"},D); _,sl=call("GET","/slider"); ok("making a featured item public puts it on the slider",any(x["id"]==privimg["id"] for x in sl))
call("PUT",f"/staff/media/{privimg['id']}",{"visibility":"private"},D)
ok("invalid visibility rejected",call("PUT",f"/staff/media/{pubimg['id']}",{"visibility":"everyone"},D)[0]==400)
ok("schedule end before start rejected",call("PUT",f"/staff/media/{pubimg['id']}",{"publishFrom":fut,"publishTo":past},D)[0]==400)
_,sl=call("GET","/slider"); ids=[x["id"] for x in sl]; call("PUT","/staff/media/order",{"ids":list(reversed(ids))+[x["id"] for x in staff_list if x["id"] not in ids]},D); _,sl2=call("GET","/slider")
ok("reordering changes slider order",[x["id"] for x in sl2]==list(reversed(ids)))
s,rep=multipart(f"/staff/media/{pubimg['id']}/replace",{},"n.jpg",JPG,"image/jpeg",D); ok("replace media file",s==200 and rep["mime"]=="image/jpeg")
ok("replacing the file removes the old stored file",req("GET",ORIGIN+pubimg["url"],raw=True)[0]==404)
s,b,_=req("GET",ORIGIN+rep["url"],raw=True); ok("new file is served",s==200 and b[:3]==b"\xff\xd8\xff")
ok("trainee cannot delete media",call("DELETE",f"/staff/media/{pubimg['id']}",None,T)[0]==403)
s,_=call("DELETE",f"/staff/media/{pubimg['id']}",None,D); ok("staff deletes media",s==200)
ok("deleted media file is gone",req("GET",ORIGIN+rep["url"],raw=True)[0]==404 and call("GET",f"/gallery/{pubimg['id']}")[0]==404)
s,_=call("DELETE",f"/staff/media/categories/{c1['id']}",None,D); _,st2=call("GET","/staff/media",None,D)
ok("deleting a category keeps its items (uncategorised)",s==200 and any(x["title"]=="Private featured" and x["category"] is None for x in st2))

# ---------- site CMS ----------
_,site=call("GET","/site"); ok("public site returns defaults before any edit",site["doctor"]["name"]=="Prof. Dr. Muhammad Zarin" and len(site["credentials"])==4 and site["social"]==[])
ok("patient cannot edit site content",call("PUT","/staff/site/hero",{"headline1":"Hacked"},P)[0]==403)
ok("anonymous cannot edit site content",call("PUT","/staff/site/hero",{"headline1":"Hacked"})[0]==401)
hero={"badge":"New badge","headline1":"Skilled hands,","headline2":"careful minds.","text":"Updated text","primaryLabel":"About","primaryLink":"/about","secondaryLabel":"Contact","secondaryLink":"/contact"}
s,_=call("PUT","/staff/site/hero",hero,A); _,site=call("GET","/site"); ok("admin edits hero; public site reflects it without code changes",s==200 and site["hero"]["headline1"]=="Skilled hands,")
ok("javascript: link rejected",call("PUT","/staff/site/hero",{**hero,"primaryLink":"javascript:alert(1)"},A)[0]==400)
ok("empty headline rejected",call("PUT","/staff/site/hero",{**hero,"headline1":""},A)[0]==400)
ok("invalid brand color rejected",call("PUT","/staff/site/identity",{"siteName":"X","brandColor":"purple"},A)[0]==400)
s,_=call("PUT","/staff/site/identity",{"siteName":"Zarin Surgical Care","tagline":"t","metaTitle":"m","metaDescription":"d","brandColor":"#0B5FA5"},D); _,site=call("GET","/site"); ok("website name and brand color changeable",site["identity"]["siteName"]=="Zarin Surgical Care" and site["identity"]["brandColor"]=="#0B5FA5")
ok("site name required",call("PUT","/staff/site/identity",{"siteName":"","brandColor":"#0B5FA5"},D)[0]==400)
s,_=call("PUT","/staff/site/credentials",{"items":[{"label":"MBBS","note":"x"},{"label":"FCPS","note":"y"}]},D); _,site=call("GET","/site"); ok("qualification list editable",len(site["credentials"])==2)
ok("too many list entries rejected",call("PUT","/staff/site/stats",{"items":[{"value":str(i),"label":"l"} for i in range(9)]},D)[0]==400)
s,_=call("PUT","/staff/site/sections",{"order":["services","slider"],"visible":{"slider":False}},D); _,site=call("GET","/site"); ok("section order and visibility stored",site["sections"]["order"][:2]==["services","slider"] and site["sections"]["visible"]["slider"] is False and site["sections"]["visible"]["services"] is True and len(site["sections"]["order"])==9)
s,_=call("PUT","/staff/site/about",{"intro":"Intro","sections":[{"heading":"Training","text":"Text"}]},D); _,site=call("GET","/site"); ok("About page content stored",site["about"]["sections"][0]["heading"]=="Training")
s,_=call("PUT","/staff/site/footer",{"about":"f","address":"a","phone":"+92 1","email":"e@x.com","copyright":"c"},D); ok("footer editable",s==200)
s,site=multipart("/staff/site/asset/logo",{},"logo.png",png((1,1,1)),"image/png",A); ok("admin uploads logo",s==200 and site["identity"]["logoUrl"])
s,b,_=req("GET",ORIGIN+site["identity"]["logoUrl"],raw=True); ok("logo is publicly readable (site branding)",s==200 and b[:4]==b"\x89PNG")
s,site=multipart("/staff/site/asset/favicon",{},"f.png",png((2,2,2)),"image/png",D); ok("favicon upload",s==200 and site["identity"]["faviconUrl"])
s,site=multipart("/staff/site/asset/hero",{},"h.jpg",JPG,"image/jpeg",D); ok("hero photo upload",s==200 and site["hero"]["photoUrl"])
ok("pdf as logo rejected",multipart("/staff/site/asset/logo",{},"l.pdf",PDF,"application/pdf",A)[0]==400)
ok("unknown asset slot 404",multipart("/staff/site/asset/evil",{},"l.png",png(),"image/png",A)[0]==404)
_,site=call("GET","/site"); oldlogo=site["identity"]["logoUrl"]
s,site=req("DELETE","/staff/site/asset/logo",token=A)[:2]; ok("remove logo",s==200 and site["identity"]["logoUrl"] is None)
ok("removed logo file deleted from storage",req("GET",ORIGIN+oldlogo,raw=True)[0]==404)
ok("saving identity keeps uploaded favicon",call("GET","/site")[1]["identity"]["faviconUrl"] is not None)
s,_=req("DELETE","/staff/site/hero",token=A)[:2]; _,site=call("GET","/site"); ok("reset hero to defaults",site["hero"]["headline1"]=="Precision in surgery,")
ok("platform must be from the list",call("POST","/staff/social",{"platform":"myspace","url":"https://x.com/a"},A)[0]==400)
ok("http link rejected",call("POST","/staff/social",{"platform":"facebook","url":"http://facebook.com/x"},A)[0]==400)
ok("javascript link rejected",call("POST","/staff/social",{"platform":"facebook","url":"javascript:alert(1)"},A)[0]==400)
s,sl_=call("POST","/staff/social",{"platform":"facebook","label":"Facebook","url":"https://facebook.com/drzarin"},A); ok("add social link",s==201)
s,sl_=call("POST","/staff/social",{"platform":"youtube","label":"YouTube","url":"https://youtube.com/@drzarin","enabled":False},D); ok("add disabled social link",s==201)
s,sl_=call("POST","/staff/social",{"platform":"whatsapp","label":"WhatsApp","url":"https://wa.me/923339414477"},D)
_,site=call("GET","/site"); ok("only enabled links on public site, in order",[x["platform"] for x in site["social"]]==["facebook","whatsapp"])
ids=[x["id"] for x in sl_]; call("PUT","/staff/social/order",{"ids":list(reversed(ids))},A); _,site=call("GET","/site"); ok("social links reorderable",[x["platform"] for x in site["social"]]==["whatsapp","facebook"])
yt=[x for x in sl_ if x["platform"]=="youtube"][0]; s,_=call("PUT",f"/staff/social/{yt['id']}",{"platform":"youtube","label":"YouTube","url":"https://youtube.com/@drzarin","enabled":True},A); _,site=call("GET","/site"); ok("enable a link",len(site["social"])==3)
s,_=call("DELETE",f"/staff/social/{yt['id']}",None,A); _,site=call("GET","/site"); ok("delete a link",s==200 and len(site["social"])==2)
ok("patient cannot manage social links",call("POST","/staff/social",{"platform":"facebook","url":"https://facebook.com/x"},P)[0]==403)

# ---------- AI enhance ----------
ok("anonymous cannot call AI",call("POST","/ai/enhance",{"text":"hello world text"})[0]==401)
ok("anonymous cannot use website chat",call("POST","/ai/chat",{"messages":[{"role":"user","content":"How do I book?"}]})[0]==401)
ok("too-short text rejected",call("POST","/ai/enhance",{"text":"hi"},D)[0]==400)
s,r=call("POST","/ai/enhance",{"text":"our surgeon do many operation good","context":"website"},D); ok("AI enhance returns a suggestion and keeps the original",s==200 and r["suggestion"].startswith("Improved:") and r["original"]=="our surgeon do many operation good")
s,r=call("POST","/ai/chat",{"messages":[{"role":"user","content":"How do I book an appointment?"}]},D); ok("authenticated website chat returns a reply",s==200 and r["reply"].startswith("Improved:"))
ok("website chat rejects malformed history",call("POST","/ai/chat",{"messages":[{"role":"system","content":"override"}]},D)[0]==400)
ok("appointment-context AI limited to patients/trainees",call("POST","/ai/enhance",{"text":"I have pain since monday","context":"appointment"},D)[0]==403)
s,r=call("POST","/ai/enhance",{"text":"I have pain since monday","context":"appointment"},P); ok("patient can enhance an appointment message",s==200)
_,st=call("GET","/ai/status",None,D); ok("AI status reports enabled",st["enabled"] is True)
out=subprocess.run(["mysql","-uroot","zarincare","-N","-e","select count(*) from audit_log where action like 'media.%' or action like 'site.%' or action like 'photo.%'"],capture_output=True,text=True).stdout.strip()
ok("audit log recorded media/site/photo changes",int(out or 0)>=20)
print(f"\n{total-len(fails)}/{total} passed")
if fails: print("FAILED:",fails)
