import json, urllib.request, urllib.error, datetime, re, time, os
API="http://localhost:5000/api"
def call(method,path,body=None,token=None,base=API):
    r=urllib.request.Request(base+path,data=json.dumps(body).encode() if body is not None else None,method=method,headers={"Content-Type":"application/json",**({"Authorization":"Bearer "+token} if token else {})})
    try:
        with urllib.request.urlopen(r) as x: return x.status, json.load(x) if x.length!=0 else {}
    except urllib.error.HTTPError as e:
        try: return e.code, json.load(e)
        except Exception: return e.code, {}
fails=[]; total=0
def ok(n,c):
    global total; total+=1
    if not c: fails.append(n)
    print(("PASS " if c else "FAIL ")+n)
login=lambda e,p,r: call("POST","/auth/login",{"identifier":e,"password":p,"role":r})
_,l=login("doctor@zarincare.pk","Doctor@123","doctor"); D=l["token"]
_,l=login("patient@zarincare.pk","Patient@123","patient"); P=l["token"]
_,l=login("trainee@zarincare.pk","Trainee@123","trainee"); T=l["token"]
DOC="u_doctor_zarin"
today=datetime.date.today()
def nxt(wd,after=3):
    return next(today+datetime.timedelta(days=i) for i in range(after,70) if (today+datetime.timedelta(days=i)).weekday()==wd)
mon=nxt(0).isoformat(); tue=nxt(1).isoformat(); wed=nxt(2).isoformat(); thu=nxt(3).isoformat(); sat=nxt(5).isoformat()

# ---------- auth & roles ----------
ok("doctor/patient/trainee demo logins work",bool(D and P and T))
st,_=login("patient@zarincare.pk","Patient@123","doctor"); ok("patient credentials rejected on doctor login",st==401)
st,_=call("GET","/doctor/appointments",token=P); ok("patient cannot call doctor API (403)",st==403)
st,_=call("GET","/doctor/appointments"); ok("no token -> 401",st==401)
st,_=call("GET","/doctor/sessions",token=T); ok("trainee cannot call doctor sessions API",st==403)
st,_=call("GET","/trainee/sessions",token=P); ok("patient cannot call trainee API",st==403)
# trainee registration + approval
st,r=call("POST","/auth/register/trainee",{"name":"Dr. Test Trainee","email":"tt@example.com","phone":"0312 3456789","password":"Trainee1234!","institution":"KTH","trainingLevel":"PGR"}); uid_=r.get("userId"); ok("trainee registers",st==201)
log=open(os.environ.get("APILOG","/tmp/api3.log")).read(); code=re.findall(r"verification code is (\d{6})",log)[-1]
st,r=call("POST","/auth/otp/verify",{"userId":uid_,"code":code}); ok("OTP verify -> pending approval (no token)",st==200 and r.get("pending") and "token" not in r)
st,r=login("tt@example.com","Trainee1234!","trainee"); ok("unapproved trainee cannot sign in",st==403 and r.get("code")=="PENDING")
_,tr=call("GET","/doctor/trainees",token=D); ok("doctor sees pending trainee",any(t["id"]==uid_ and t["status"]=="pending" for t in tr))
st,_=call("PATCH",f"/doctor/trainees/{uid_}",{"status":"approved"},D); ok("doctor approves trainee",st==200)
st,r=login("tt@example.com","Trainee1234!","trainee"); T2=r["token"]; ok("approved trainee signs in",st==200)

# ---------- availability engine ----------
_,av=call("GET","/doctor/availability",token=D)
ids={c["name"]:c["id"] for c in av["centers"]}; kth=ids["Khyber Teaching Hospital"]; nw=ids["Northwest General Hospital & Research Center"]
ok("online (Zoom) is a virtual center in availability","online" in [c["id"] for c in av["centers"]])
_,s=call("GET",f"/doctors/{DOC}/slots?date={mon}&center={kth}"); ok("Monday KTH has 10 slots from center hours",len(s["slots"])==10)
_,s=call("GET",f"/doctors/{DOC}/slots?date={sat}&center={kth}"); ok("Saturday no slots",s["slots"]==[])
_,s=call("GET",f"/doctors/{DOC}/slots?date={mon}&center=online"); on=[x["time"] for x in s["slots"]]; ok("online Monday 6-8pm: 4 slots (30 min)",on==["06:00 PM","06:30 PM","07:00 PM","07:30 PM"])
_,s=call("GET",f"/doctors/{DOC}/slots?date={sat}&center=online"); ok("online Saturday not offered",s["slots"]==[])
st,_=call("PUT",f"/doctor/availability/weekly/{kth}",{"days":{d:{"on":d=="Monday","start":"09:00","end":"10:00"} for d in["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"]},"slotMins":20},P); ok("patient cannot edit hours",st==403)
st,_=call("PUT",f"/doctor/availability/weekly/{kth}",{"days":{d:{"on":d=="Monday","start":"14:00","end":"09:00"} for d in["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"]},"slotMins":20},D); ok("end before start rejected",st==400)

# ---------- in-person booking ----------
st,a1=call("POST","/patient/appointments",{"doctorId":DOC,"centerId":kth,"date":mon,"time":"09:00 AM","type":"Consultation","notes":"abdominal pain"},P); ok("patient books in-person slot (pending)",st==201 and a1["status"]=="pending" and a1["mode"]=="in_person" and a1["centerId"]==kth)
st,_=call("POST","/patient/appointments",{"doctorId":DOC,"centerId":kth,"date":mon,"time":"09:00 AM"},T); ok("double booking same slot rejected (409)",st==409)
st,_=call("POST","/patient/appointments",{"doctorId":DOC,"centerId":kth,"date":sat,"time":"09:00 AM"},P); ok("off-day booking rejected",st==400)
st,_=call("POST","/patient/appointments",{"doctorId":DOC,"centerId":kth,"date":(today-datetime.timedelta(days=1)).isoformat(),"time":"09:00 AM"},P); ok("past date rejected",st==400)
_,pays=call("GET","/patient/payments",token=P); ok("fee invoice created for consultation (PKR 3000, unpaid)",any(p["appointmentId"]==a1["id"] and p["amount"]==3000 and p["status"]=="unpaid" for p in pays))
_,notes=call("GET","/notifications",token=D); ok("doctor notified with link to appointments",any("New appointment request" in n["text"] and n["link"]=="/doctor/appointments" for n in notes))

# ---------- online (Zoom) booking, accept, postpone, delete ----------
st,a2=call("POST","/patient/appointments",{"doctorId":DOC,"mode":"online","date":tue,"time":"06:30 PM","type":"Consultation","notes":"zoom please"},P); ok("patient books ONLINE appointment (no center)",st==201 and a2["mode"]=="online" and a2["centerId"] is None and a2["meeting"] is None)
st,_=call("POST","/patient/appointments",{"doctorId":DOC,"mode":"online","date":tue,"time":"09:00 AM"},P); ok("online time outside online hours rejected",st==400)
_,pl=call("GET","/patient/appointments",token=P); x=[a for a in pl if a["id"]==a2["id"]][0]; ok("pending online appt has no meeting link for patient",x["meeting"] is None)
st,r=call("PATCH",f"/doctor/appointments/{a2['id']}",{"status":"confirmed"},D)
ok("doctor accepts -> Zoom meeting created",st==200 and r["status"]=="confirmed" and r["meeting"] and r["meeting"]["provider"]=="zoom" and r["meeting"]["joinUrl"].startswith("https://zoom.us/j/"))
ok("doctor view includes host start link",r["meeting"].get("hostUrl","").find("zak=SECRETHOST")>0)
zl=json.load(open("/tmp/zoomlog.json")); cm=[z for z in zl if z["method"]=="POST" and z["url"]=="/v2/users/me/meetings"][-1]
ok("Zoom create request correct (type 2, Asia/Karachi, local start time, 30 min)",cm["body"]["type"]==2 and cm["body"]["timezone"]=="Asia/Karachi" and cm["body"]["start_time"]==f"{tue}T18:30:00" and cm["body"]["duration"]==30 and cm["body"]["settings"]["waiting_room"] and cm["auth"].startswith("Bearer tok_"))
_,pl=call("GET","/patient/appointments",token=P); x=[a for a in pl if a["id"]==a2["id"]][0]
ok("patient sees join link after acceptance",x["meeting"] and x["meeting"]["joinUrl"].startswith("https://zoom.us/j/"))
ok("patient never receives the host start link","SECRETHOST" not in json.dumps(pl))
_,tl=call("GET","/patient/appointments",token=T); ok("trainee cannot see patient's appointments/meetings",a2["id"] not in json.dumps(tl))
# postpone
st,r=call("POST",f"/doctor/appointments/{a2['id']}/postpone",{"date":wed,"time":"07:00 PM"},D); ok("doctor postpones online appt to new date/time",st==200 and r["date"]==wed and r["time"]=="07:00 PM" and r["status"]=="confirmed")
zl=json.load(open("/tmp/zoomlog.json")); pt=[z for z in zl if z["method"]=="PATCH"][-1]; ok("Zoom meeting rescheduled via PATCH",pt["body"]["start_time"]==f"{wed}T19:00:00")
_,notes=call("GET","/notifications",token=P); ok("patient notified of postponement",any("was moved" in n["text"] for n in notes))
st,_=call("POST",f"/doctor/appointments/{a2['id']}/postpone",{"date":wed,"time":"09:00 AM"},D); ok("postpone to non-slot time rejected",st==400)
st,_=call("POST",f"/doctor/appointments/{a1['id']}/postpone",{"date":mon,"time":"09:30 AM"},D); ok("postpone in-person within hours ok",st==200)
st,_=call("POST",f"/doctor/appointments/{a1['id']}/postpone",{"date":mon,"time":"09:30 AM"},P); ok("patient cannot postpone",st==403)
# schedule by doctor
_,pp=call("GET","/doctor/people?q=Ahmed",token=D); ok("doctor can search patients",any(p["id"]=="u_patient_demo" for p in pp))
st,r=call("POST","/doctor/appointments",{"patientId":"u_patient_demo","mode":"online","date":thu,"time":"06:00 PM","type":"Consultation"},D); a3=r
ok("doctor schedules online appt for patient (auto-confirmed + Zoom)",st==201 and r["status"]=="confirmed" and r["meeting"]["joinUrl"])
_,notes=call("GET","/notifications",token=P); ok("patient notified of doctor-scheduled appt",any("scheduled an appointment for you" in n["text"] for n in notes))
# cancel -> meeting deleted
st,r=call("PATCH",f"/doctor/appointments/{a3['id']}",{"status":"cancelled"},D); zl=json.load(open("/tmp/zoomlog.json"))
ok("cancelling deletes the Zoom meeting",st==200 and r["status"]=="cancelled" and any(z["method"]=="DELETE" for z in zl))
st,_=call("PATCH",f"/doctor/appointments/{a3['id']}",{"status":"confirmed"},D); ok("cancelled appointment cannot be re-confirmed (409)",st==409)
st,r=call("DELETE",f"/doctor/appointments/{a3['id']}",token=D); ok("doctor deletes cancelled appointment",st==200)
_,dl=call("GET","/doctor/appointments",token=D); ok("deleted appointment disappears from lists",a3["id"] not in json.dumps(dl))
st,_=call("DELETE",f"/doctor/appointments/{a2['id']}",token=D); ok("confirmed appointment cannot be deleted directly (409)",st==409)
st,_=call("DELETE",f"/doctor/appointments/{a1['id']}",token=P); ok("patient cannot delete",st==403)
# slot freed after cancel+delete
st,r=call("POST","/patient/appointments",{"doctorId":DOC,"mode":"online","date":thu,"time":"06:00 PM"},T); ok("slot is bookable again after cancel/delete (trainee books)",st==201 and r["patientName"]=="Dr. Sara Ali")
a4=r
# trainee booking disabled by doctor setting
call("PUT","/doctor/profile",{"profile":{"settings":{"traineeBooking":False}}},D)
st,_=call("POST","/patient/appointments",{"doctorId":DOC,"mode":"online","date":thu,"time":"06:30 PM"},T); ok("trainee booking can be disabled by the doctor (403)",st==403)
call("PUT","/doctor/profile",{"profile":{"settings":{"traineeBooking":True}}},D)
# manual meeting link
st,r=call("POST",f"/doctor/appointments/{a4['id']}/meeting",{"joinUrl":"https://meet.example.com/abc"},D); ok("manual meeting link can be attached",st==200 and r["meeting"]["provider"]=="manual")
st,_=call("POST",f"/doctor/appointments/{a4['id']}/meeting",{"joinUrl":"javascript:alert(1)"},D); ok("non-https meeting link rejected",st==400)
st,_=call("POST",f"/doctor/appointments/{a1['id']}/meeting",{},D); ok("in-person appointment cannot get a meeting",st==400)
# zoom failure surfaces cleanly
st,r=call("PATCH",f"/doctor/appointments/{a1['id']}",{"status":"confirmed"},D); ok("in-person accept has no meeting",st==200 and r["meeting"] is None)
st,h=call("GET",f"/doctor/appointments/{a2['id']}/history",token=D); ok("audit trail records create/confirm/postpone",st==200 and [e["action"] for e in h][:3]==["created","status:confirmed","postponed"])

# ---------- lifecycle ----------
st,_=call("PATCH",f"/doctor/appointments/{a1['id']}",{"status":"completed"},D); ok("confirmed -> completed",st==200)
st,_=call("PATCH",f"/doctor/appointments/{a1['id']}",{"status":"pending"},D); ok("completed cannot go back (409)",st==409)
st,_=call("PATCH",f"/doctor/appointments/{a2['id']}",{"status":"pending"},D); ok("invalid status value rejected",st in(400,409))

# ---------- follow-up policy ----------
_,fu=call("GET",f"/patient/follow-up?doctorId={DOC}",token=P); ok("follow-up eligible after completed consultation, fee 0",fu["eligible"] and fu["fee"]==0 and fu["previous"]["id"])
prev=fu["previous"]["id"]
st,r=call("POST","/patient/appointments",{"doctorId":DOC,"centerId":kth,"date":nxt(2,5).isoformat(),"time":"09:00 AM","type":"Follow-up"},P)
ok("eligible follow-up is linked to previous consultation and fee-waived",st==201 and r["followUp"]["eligible"] and r["feeWaived"] and r["followUpOf"]==prev)
_,pays=call("GET","/patient/payments",token=P); ok("no payable invoice generated for free follow-up",not any(p["appointmentId"]==r["id"] for p in pays))
_,fu2=call("GET",f"/patient/follow-up?doctorId={DOC}",token=P); ok("second free follow-up for same consultation is NOT eligible",not fu2["eligible"] and fu2["fee"]==3000)
st,r2=call("POST","/patient/appointments",{"doctorId":DOC,"centerId":kth,"date":nxt(4,5).isoformat(),"time":"09:00 AM","type":"Follow-up"},P); _,pays=call("GET","/patient/payments",token=P)
ok("ineligible follow-up still books but with the normal fee and an explanation",st==201 and not r2["feeWaived"] and r2["followUp"]["eligible"]==False and any(p["appointmentId"]==r2["id"] and p["amount"]==3000 for p in pays))
_,fu3=call("GET",f"/patient/follow-up?doctorId={DOC}",token=T2); ok("a different user has no follow-up eligibility (no history leakage)",not fu3["eligible"] and "previous" not in fu3)

# ---------- sessions & access control ----------
def mk(title,access,**kw): return call("POST","/doctor/sessions",{"title":title,"access":access,"date":(today+datetime.timedelta(days=4)).isoformat(),"time":"05:00 PM","durationMin":60,"status":"scheduled","type":"lecture",**kw},D)
st,pub=mk("Public awareness talk","public",createMeeting=True,type="awareness"); ok("doctor creates public session with Zoom meeting",st==201 and pub["hasMeeting"] and pub["meeting"]["provider"]=="zoom")
st,trn=mk("Trainee lecture","trainees",createMeeting=True); ok("create trainees-only session",st==201)
st,sel=mk("Selected: surgical masterclass","selected",createMeeting=True,participantIds=[uid_]); ok("create selected-participants session",st==201 and sel["participantCount"]==1)
st,_=mk("Selected with nobody","selected"); ok("selected session needs participants",st==400)
st,needs_link=mk("Trainee manual-link session","trainees",status="draft"); ok("draft session created without a meeting",st==201 and needs_link["status"]=="draft")
st,_=call("POST",f"/doctor/sessions/{needs_link['id']}/publish",{},D); ok("draft cannot publish without a meeting",st==409)
st,_=call("POST",f"/doctor/sessions/{needs_link['id']}/meeting",{"joinUrl":"https://zoom.us/j/123456789"},D)
st,published=call("POST",f"/doctor/sessions/{needs_link['id']}/publish",{},D)
ok("draft publishes after a meeting link is added",st==200 and published["status"]=="scheduled" and published["hasMeeting"])
st,drf=call("POST","/doctor/sessions",{"title":"Draft hidden","access":"public","date":(today+datetime.timedelta(days=6)).isoformat(),"time":"05:00 PM"},D); ok("draft session created",drf["status"]=="draft")
_,pubs=call("GET","/sessions/public"); names=[s["title"] for s in pubs["upcoming"]]
ok("public list shows only published PUBLIC sessions",names==["Public awareness talk"])
ok("public viewer gets join link for public session",pubs["upcoming"][0]["joinUrl"].startswith("https://zoom.us/j/"))
ok("public response never contains host links","SECRETHOST" not in json.dumps(pubs))
_,t1=call("GET","/trainee/sessions",token=T); n1=[s["title"] for s in t1["upcoming"]]
ok("trainee A (not invited) sees public + trainees-only, NOT the selected session",set(n1)=={"Public awareness talk","Trainee lecture","Trainee manual-link session"})
_,t2=call("GET","/trainee/sessions",token=T2); n2=[s["title"] for s in t2["upcoming"]]
ok("invited trainee B also sees the selected session with invitation flag",set(n2)=={"Public awareness talk","Trainee lecture","Selected: surgical masterclass","Trainee manual-link session"} and [s for s in t2["upcoming"] if s["invited"]][0]["title"].startswith("Selected"))
ok("restricted join links/titles not leaked to uninvited trainee","masterclass" not in json.dumps(t1) and sel["id"] not in json.dumps(t1))
_,ov=call("GET","/trainee/overview",token=T2); ok("trainee overview lists invitation",len(ov["invitations"])==1)
_,notes=call("GET","/notifications",token=uid_ and T2); ok("invited trainee notified",any("masterclass" in n["text"] for n in notes))
# live status only by host action
ok("session is not 'live' just because it is scheduled",all(s["status"]=="scheduled" for s in pubs["upcoming"]) and pubs["live"]==[])
st,_=call("POST",f"/doctor/sessions/{pub['id']}/end",token=D); ok("cannot end a session that is not live (409)",st==409)
st,r=call("POST",f"/doctor/sessions/{pub['id']}/start",token=D); ok("host starts session -> live",st==200 and r["status"]=="live")
_,pubs=call("GET","/sessions/public"); ok("public live list now shows it",len(pubs["live"])==1)
_,notes=call("GET","/notifications",token=T); ok("trainees notified that a trainees session... (public sessions notify nobody)",not any("Public awareness" in n["text"] and "live now" in n["text"] for n in notes))
# recording rules
st,_=call("PUT",f"/doctor/sessions/{pub['id']}/recording",{"recordingUrl":"http://insecure","recordingAccess":"public"},D); ok("non-https recording link rejected",st==400)
call("POST",f"/doctor/sessions/{pub['id']}/end",token=D)
st,_=call("PUT",f"/doctor/sessions/{pub['id']}/recording",{"recordingUrl":"https://example.com/rec1","recordingAccess":"trainees","summary":"Recap"},D)
_,pubs=call("GET","/sessions/public"); p0=pubs["past"][0]; ok("completed session appears in past list; trainees-only recording hidden from public",p0["hasRecording"] and p0["recordingUrl"] is None)
_,t1=call("GET","/trainee/sessions",token=T); ok("trainee can watch trainees-only recording",t1["past"][0]["recordingUrl"]=="https://example.com/rec1")
call("PUT",f"/doctor/sessions/{pub['id']}/recording",{"recordingUrl":"https://example.com/rec1","recordingAccess":"public"},D); _,pubs=call("GET","/sessions/public"); ok("public recording visible to anonymous visitors",pubs["past"][0]["recordingUrl"]=="https://example.com/rec1")
# postpone / cancel / delete sessions
newd=(today+datetime.timedelta(days=9)).isoformat()
st,r=call("PUT",f"/doctor/sessions/{trn['id']}",{"date":newd,"time":"06:00 PM"},D); zl=json.load(open("/tmp/zoomlog.json")); ok("postpone session: updates time and the Zoom meeting",st==200 and r["date"]==newd and r["time"]=="06:00 PM" and zl[-1]["method"]=="PATCH" and zl[-1]["body"]["start_time"]==f"{newd}T18:00:00")
_,notes=call("GET","/notifications",token=T); ok("trainees notified of the reschedule",any("rescheduled" in n["text"] for n in notes))
st,r=call("POST",f"/doctor/sessions/{trn['id']}/cancel",token=D); ok("cancel session",st==200 and r["status"]=="cancelled")
_,t1=call("GET","/trainee/sessions",token=T); ok("cancelled session no longer listed for trainees","Trainee lecture" not in json.dumps(t1))
st,_=call("DELETE",f"/doctor/sessions/{trn['id']}",token=D); ok("delete session",st==200)
_,ds=call("GET","/doctor/sessions",token=D); ok("deleted session gone from doctor list",trn["id"] not in json.dumps(ds))
st,_=call("PUT",f"/doctor/sessions/{sel['id']}/participants",{"userIds":[]},D); st2,r=call("POST",f"/doctor/sessions/{sel['id']}/start",token=D)
_,t2=call("GET","/trainee/sessions",token=T2); ok("revoking a participant removes the selected session from their view","masterclass" not in json.dumps(t2))
st,_=call("POST",f"/doctor/sessions/{pub['id']}/meeting",{},P); ok("patient cannot manage session meetings",st==403)
# Zoom failure handling
st,r=call("POST","/doctor/sessions",{"title":"FAIL please","access":"public","date":newd,"time":"05:00 PM","status":"scheduled","createMeeting":True},D); ok("Zoom API error saves an unpublished draft without notifying invitees",st==201 and r["status"]=="draft" and "Zoom" in (r.get("meetingError") or "") and not r["hasMeeting"])

# ---------- misc security ----------
st,_=call("POST","/centers",{"name":"x","address":"y"}); ok("anonymous cannot create centers",st==401)
st,_=call("POST","/centers",{"name":"x","address":"y"},P); ok("patient cannot create centers",st==403)
_,me=call("GET","/me",token=P); ok("API never returns password hash","_hash" not in json.dumps(me) and "password" not in json.dumps(me).lower())
_,oa=call("GET","/doctor/appointments",token=D); ok("doctor appointments list is non-empty and typed",len(oa)>3 and all("status" in a for a in oa))
print(f"\n{total-len(fails)}/{total} passed"); 
if fails: print("FAILED:",fails)
