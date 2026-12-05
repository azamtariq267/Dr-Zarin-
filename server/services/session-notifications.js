import { q, tx } from "../db.js";
import { notify, sqlTime12, TZ } from "../util.js";

const sessionTime = (session) => `${session.start_at.slice(0, 10)} at ${sqlTime12(session.start_at.slice(11))} PKT`;

export async function sessionAudience(session, conn) {
  let rows;
  if (session.access === "selected") {
    rows = await q(
      "SELECT u.id, u.role FROM session_participants sp JOIN users u ON u.id = sp.user_id WHERE sp.session_id = ? AND u.status = 'approved' AND u.verified = 1 AND u.disabled_at IS NULL",
      [session.id],
      conn,
    );
  } else if (session.access === "trainees") {
    rows = await q("SELECT id, role FROM users WHERE role = 'trainee' AND status = 'approved' AND verified = 1 AND disabled_at IS NULL", [], conn);
  } else {
    rows = await q("SELECT id, role FROM users WHERE status = 'approved' AND verified = 1 AND disabled_at IS NULL", [], conn);
  }
  const audience = new Map(rows.map((user) => [user.id, user]));
  if (session.host_id) audience.set(session.host_id, { id: session.host_id, role: "doctor" });
  return [...audience.values()].map((user) => ({
    ...user,
    link: user.id === session.host_id ? "/doctor/sessions" : session.access === "public" ? "/live" : user.role === "trainee" ? "/trainee/sessions" : "/live",
  }));
}

async function sendMilestone(conn, session, message) {
  for (const recipient of await sessionAudience(session, conn)) {
    await notify(recipient.id, message, recipient.link, conn);
  }
}

function localNow() {
  return new Date().toLocaleString("sv-SE", { timeZone: TZ, hour12: false }).replace("T", " ");
}

let running = false;
export async function notifySessionMilestones() {
  if (running) return;
  running = true;
  try {
    const now = localNow();
    await tx(async (conn) => {
      const reminders = await q(
        "SELECT id, title, start_at, host_id, access FROM sessions WHERE status = 'scheduled' AND deleted_at IS NULL AND reminder_sent_at IS NULL AND start_at > ? AND start_at <= DATE_ADD(?, INTERVAL 15 MINUTE) ORDER BY start_at LIMIT 100 FOR UPDATE",
        [now, now],
        conn,
      );
      for (const session of reminders) {
        await q("UPDATE sessions SET reminder_sent_at = UTC_TIMESTAMP() WHERE id = ? AND reminder_sent_at IS NULL", [session.id], conn);
        await sendMilestone(conn, session, `Reminder: ${session.title} starts in 15 minutes (${sessionTime(session)}).`, );
      }

      const starts = await q(
        "SELECT id, title, start_at, host_id, access FROM sessions WHERE status = 'scheduled' AND deleted_at IS NULL AND start_notified_at IS NULL AND start_at <= ? ORDER BY start_at LIMIT 100 FOR UPDATE",
        [now],
        conn,
      );
      for (const session of starts) {
        await q("UPDATE sessions SET start_notified_at = UTC_TIMESTAMP() WHERE id = ? AND start_notified_at IS NULL", [session.id], conn);
        const recipients = await sessionAudience(session, conn);
        for (const recipient of recipients) {
          const message = recipient.id === session.host_id
            ? `Scheduled start time reached: ${session.title} (${sessionTime(session)}). Open the host meeting link and start the session.`
            : `${session.title} is scheduled to start now (${sessionTime(session)}). Join when the host starts the meeting.`;
          await notify(recipient.id, message, recipient.link, conn);
        }
      }
    });
  } finally {
    running = false;
  }
}
