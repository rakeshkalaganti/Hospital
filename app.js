// app.js
// Simple doctor list, availability and booking logic.
// Stores appointments to localStorage so page refresh preserves them.

/* -----------------------------
   Sample doctors data
------------------------------*/
const doctors = [
  { id: "d1", name: "Dr. Priya Sharma", specialty: "General Physician" },
  { id: "d2", name: "Dr. Arjun Patel", specialty: "Emergency Medicine" },
  { id: "d3", name: "Dr. Meera Rao", specialty: "Diagnostic Lab" },
  { id: "d4", name: "Dr. Vikram Singh", specialty: "Surgery" }
];

/* -----------------------------
   Helpers
------------------------------*/

// Simple seeded PRNG from string (deterministic for doctor+date)
function seededRandom(seed) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24);
  }
  return function () {
    h += 0x6D2B79F5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Build time slots: 09:00 to 17:00 every 30 minutes
function buildAllSlots() {
  const slots = [];
  const start = 9 * 60;   // minutes
  const end = 17 * 60;    // minutes
  for (let m = start; m < end; m += 30) {
    const hh = String(Math.floor(m / 60)).padStart(2, "0");
    const mm = String(m % 60).padStart(2, "0");
    slots.push(`${hh}:${mm}`);
  }
  return slots;
}
const ALL_SLOTS = buildAllSlots();

// Generate available slots for a doctor on a given date deterministically
function generateSlots(doctorId, dateStr) {
  // dateStr expected 'YYYY-MM-DD'
  const rng = seededRandom(doctorId + "|" + dateStr);
  const avail = [];
  ALL_SLOTS.forEach(slot => {
    // choose approximately 45% available
    if (rng() > 0.55) avail.push(slot);
  });
  // Always ensure at least 2 slots
  if (avail.length < 2) {
    // pick some fixed ones deterministically
    const rng2 = seededRandom(dateStr + doctorId);
    while (avail.length < 2) {
      const pick = ALL_SLOTS[Math.floor(rng2() * ALL_SLOTS.length)];
      if (!avail.includes(pick)) avail.push(pick);
    }
  }
  // Sort times
  avail.sort();
  return avail;
}

/* -----------------------------
   Storage helpers (localStorage)
------------------------------*/
const APPT_KEY = "healcare_appointments_v1";

function loadAppointments() {
  try {
    const raw = localStorage.getItem(APPT_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch (e) {
    console.error("Failed to load appointments", e);
    return [];
  }
}

function saveAppointments(arr) {
  localStorage.setItem(APPT_KEY, JSON.stringify(arr));
}

/* -----------------------------
   UI elements
------------------------------*/
const doctorSelect = document.getElementById("doctorSelect");
const dateInput = document.getElementById("dateInput");
const slotsContainer = document.getElementById("slotsContainer");
const slotsEl = document.getElementById("slots");
const patientForm = document.getElementById("patientForm");
const nameInput = document.getElementById("nameInput");
const phoneInput = document.getElementById("phoneInput");
const confirmBtn = document.getElementById("confirmBtn");
const doctorsList = document.getElementById("doctorsList");
const apptsList = document.getElementById("apptsList");

let selectedSlot = null;

/* -----------------------------
   Initialization
------------------------------*/
function init() {
  populateDoctors();
  renderDoctorsList();
  renderAppointments();

  // Set date min to today
  const today = new Date();
  const isoToday = today.toISOString().slice(0, 10);
  dateInput.min = isoToday;

  // Default select first doctor
  if (doctors.length) {
    doctorSelect.value = doctors[0].id;
  }

  // Events
  doctorSelect.addEventListener("change", onDoctorOrDateChange);
  dateInput.addEventListener("change", onDoctorOrDateChange);

  confirmBtn.addEventListener("click", onConfirm);

  // If date prepopulated by browser, update slots
  if (dateInput.value) onDoctorOrDateChange();
}

function populateDoctors() {
  doctorSelect.innerHTML = "";
  doctors.forEach(d => {
    const opt = document.createElement("option");
    opt.value = d.id;
    opt.textContent = `${d.name} — ${d.specialty}`;
    doctorSelect.appendChild(opt);
  });
}

function renderDoctorsList() {
  doctorsList.innerHTML = "";
  doctors.forEach(d => {
    const el = document.createElement("div");
    el.className = "doctor card";
    el.innerHTML = `
      <div class="avatar" aria-hidden="true">${initials(d.name)}</div>
      <div class="doc-meta">
        <h4>${d.name}</h4>
        <div class="role">${d.specialty}</div>
      </div>
      <div class="doc-actions">
        <button class="primary" data-doctor="${d.id}" type="button">Book</button>
      </div>
    `;
    // Attach book button
    const btn = el.querySelector("button");
    btn.addEventListener("click", () => {
      doctorSelect.value = d.id;
      // focus date input
      dateInput.focus();
      // Scroll to quick book (smooth)
      document.getElementById("book").scrollIntoView({ behavior: "smooth", block: "center" });
    });
    doctorsList.appendChild(el);
  });
}

function initials(name) {
  return name.split(" ").slice(0,2).map(s => s[0]).join("").toUpperCase();
}

/* -----------------------------
   Slot handling
------------------------------*/
function onDoctorOrDateChange() {
  selectedSlot = null;
  clearSlots();
  patientForm.style.display = "none";
  const doctorId = doctorSelect.value;
  const date = dateInput.value;
  if (!doctorId || !date) {
    slotsContainer.style.display = "none";
    return;
  }
  // If chosen date is in the past, reject
  const chosen = new Date(date + "T00:00:00");
  const today = new Date();
  today.setHours(0,0,0,0);
  if (chosen < today) {
    alert("Please select today or a future date.");
    dateInput.value = "";
    slotsContainer.style.display = "none";
    return;
  }

  const available = generateSlots(doctorId, date);
  if (available.length === 0) {
    slotsContainer.style.display = "none";
    return;
  }
  slotsContainer.style.display = "block";
  available.forEach(slot => {
    const b = document.createElement("button");
    b.className = "slot";
    b.type = "button";
    b.textContent = slot;
    b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", () => {
      // toggle selection
      const all = slotsEl.querySelectorAll(".slot");
      all.forEach(x => {
        x.setAttribute("aria-pressed", "false");
      });
      b.setAttribute("aria-pressed", "true");
      selectedSlot = slot;
      // show patient form
      patientForm.style.display = "block";
      nameInput.focus();
      // enable confirm if phone/name present
      toggleConfirmButton();
    });
    slotsEl.appendChild(b);
  });
}

function clearSlots() {
  slotsEl.innerHTML = "";
}

/* -----------------------------
   Booking & validation
------------------------------*/
function toggleConfirmButton() {
  confirmBtn.disabled = !(selectedSlot && nameInput.value.trim() && validPhone(phoneInput.value));
}

function validPhone(p) {
  // basic 10-digit validation (India-style)
  const cleaned = p.replace(/\D/g, "");
  return cleaned.length >= 10;
}

nameInput.addEventListener("input", toggleConfirmButton);
phoneInput.addEventListener("input", toggleConfirmButton);

function onConfirm() {
  const doctorId = doctorSelect.value;
  const date = dateInput.value;
  const name = nameInput.value.trim();
  const phone = phoneInput.value.trim();

  if (!doctorId || !date || !selectedSlot || !name || !validPhone(phone)) {
    alert("Please complete all fields with valid information.");
    return;
  }

  const doctor = doctors.find(d => d.id === doctorId);
  const appts = loadAppointments();

  // Simple appointment object
  const appt = {
    id: "appt_" + Date.now(),
    doctorId,
    doctorName: doctor.name,
    specialty: doctor.specialty,
    date,
    slot: selectedSlot,
    patient: name,
    phone: phone.replace(/\s+/g,'')
  };

  appts.push(appt);
  saveAppointments(appts);

  // Clear selections & UI
  selectedSlot = null;
  clearSlots();
  slotsContainer.style.display = "none";
  patientForm.style.display = "none";
  nameInput.value = "";
  phoneInput.value = "";
  dateInput.value = "";

  // Re-render appointment list
  renderAppointments();

  // Brief confirmation
  alert(`Appointment booked with ${appt.doctorName} on ${formatDate(appt.date)} at ${appt.slot}.`);
}

/* -----------------------------
   Appointments UI
------------------------------*/
function renderAppointments() {
  const appts = loadAppointments();
  apptsList.innerHTML = "";

  if (!appts.length) {
    apptsList.innerHTML = `<div class="small">No appointments yet.</div>`;
    return;
  }

  // Sort upcoming first
  appts.sort((a,b) => {
    if (a.date === b.date) return a.slot.localeCompare(b.slot);
    return a.date.localeCompare(b.date);
  });

  appts.forEach(a => {
    const el = document.createElement("div");
    el.className = "appt card";
    el.innerHTML = `
      <div class="meta">
        <div>
          <div class="label">${a.doctorName}</div>
          <div class="small">${a.specialty}</div>
        </div>
        <div style="min-width:140px; text-align:right;">
          <div>${formatDate(a.date)}</div>
          <div class="small">${a.slot}</div>
        </div>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;align-items:flex-end;">
        <div class="small">${a.patient}</div>
        <button class="cancel-btn" data-id="${a.id}">Cancel</button>
      </div>
    `;
    const cancelBtn = el.querySelector(".cancel-btn");
    cancelBtn.addEventListener("click", () => {
      if (!confirm("Cancel this appointment?")) return;
      const all = loadAppointments();
      const remaining = all.filter(x => x.id !== a.id);
      saveAppointments(remaining);
      renderAppointments();
    });

    apptsList.appendChild(el);
  });
}

function formatDate(iso) {
  // iso like YYYY-MM-DD -> dd Mon yyyy
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

/* -----------------------------
   Run initialization
------------------------------*/
document.addEventListener("DOMContentLoaded", init);
