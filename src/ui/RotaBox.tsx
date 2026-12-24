"use client";
import { useState } from "react";
import { readRota, type RotaShift } from "./rota.ts";

const nice = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** Paste shifts as text. Nothing is added until the person has seen how it was read. */
export function RotaBox({ usa, onAdd }: { usa: boolean; onAdd: (shifts: RotaShift[]) => void }) {
  const [text, setText] = useState("");
  const [firstDay, setFirstDay] = useState("");
  const [order, setOrder] = useState<"" | "day" | "month">("");
  const [shown, setShown] = useState(false);
  const [note, setNote] = useState("");
  const dayFirst = order ? order === "day" : !usa;
  const { shifts, unread } = readRota(text, { firstDay, dayFirst });
  const edit = (change: () => void) => { change(); setShown(false); setNote(""); };

  return (
    <details>
      <summary>Paste my rota instead of typing</summary>
      <div>
        <label>First day of your payslip<input type="date" value={firstDay} onChange={(e) => edit(() => setFirstDay(e.target.value))} /></label>
        <label>One shift on each line<textarea rows={6} value={text} placeholder={"Mon 7:00-14:45\nTue 7:00-14:45 30 min break\nWed off"} onChange={(e) => edit(() => setText(e.target.value))} /></label>
        {/\d\/\d/.test(text) && <label>Dates are written<select value={dayFirst ? "day" : "month"} onChange={(e) => edit(() => setOrder(e.target.value as "day" | "month"))}><option value="day">Day first: 3/12 is 3 December</option><option value="month">Month first: 3/12 is March 12</option></select></label>}
        <button type="button" className="second" onClick={() => { setShown(true); setNote(""); }}>Read my rota</button>
        <div role="status">
          {note && <p><strong>{note}</strong></p>}
          {shown && (
            <>
              <p><strong>{shifts.length === 0 ? "No shifts found yet." : `Found ${shifts.length} ${shifts.length === 1 ? "shift" : "shifts"}. Check them first:`}</strong></p>
              <ul className="shifts">{shifts.map((s, i) => <li key={i}>{nice(s.date)}: {s.start} to {s.end}{s.breakMinutes ? `, ${s.breakMinutes}-minute break` : ""}</li>)}</ul>
              {unread.length > 0 && <div className="unread"><strong>We couldn’t read {unread.length === 1 ? "this line" : "these lines"}:</strong><ul className="shifts">{unread.map((u, i) => <li key={i}>“{u.line.slice(0, 80)}” {u.why}</li>)}</ul></div>}
            </>
          )}
        </div>
        {shown && shifts.length > 0 && <button type="button" className="second" onClick={() => { onAdd(shifts); setText(""); setShown(false); setNote(`${shifts.length} ${shifts.length === 1 ? "shift" : "shifts"} added below.`); }}>Use {shifts.length === 1 ? "this shift" : `these ${shifts.length} shifts`}</button>}
      </div>
    </details>
  );
}
