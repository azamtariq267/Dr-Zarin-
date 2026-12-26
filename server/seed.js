import { q } from "./db.js";

const DEFAULT_CENTERS = [
  { id: "kth", name: "Khyber Teaching Hospital", city: "Peshawar", address: "University Road, Peshawar, Pakistan", mapQuery: "Khyber Teaching Hospital Peshawar", phone: "+92 333 9414477", schedule: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((day) => ({ day, hours: ["Monday", "Tuesday", "Wednesday", "Friday"].includes(day) ? "9:00 AM - 2:00 PM" : day === "Thursday" ? "By Appointment" : "Closed", type: ["Monday", "Tuesday", "Wednesday", "Friday"].includes(day) ? "Consultation" : day === "Thursday" ? "Elective Surgery" : "Closed" })) },
  { id: "northwest-general", name: "Northwest General Hospital & Research Center", city: "Peshawar", address: "Hayatabad, Peshawar, Pakistan", mapQuery: "Northwest General Hospital & Research Center Peshawar", phone: "+92 91 111 593 383", schedule: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((day) => ({ day, hours: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].includes(day) ? "4:00 PM - 7:00 PM" : "Closed", type: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].includes(day) ? "Consultation" : "Closed" })) },
];
export async function seedCenters() {
  if ((await q("SELECT 1 FROM centers LIMIT 1")).length) return;
  for (const c of DEFAULT_CENTERS) await q("INSERT INTO centers (id, name, city, address, map_query, phone, active, schedule) VALUES (?,?,?,?,?,?,1,?)", [c.id, c.name, c.city, c.address, c.mapQuery, c.phone, JSON.stringify(c.schedule)]);
}
