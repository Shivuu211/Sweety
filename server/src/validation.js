const SLOTS = [
  "Morning (fasting)",
  "After breakfast",
  "After lunch",
  "After dinner",
];

function isValidDate(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

function validateReading({ date, slot, value }) {
  if (value === undefined || value === null || value === "") {
    return "Please enter a glucose value.";
  }
  const numberValue = Number(value);
  if (!Number.isInteger(numberValue) || numberValue < 40 || numberValue > 600) {
    return "Value must be between 40 and 600 mg/dl.";
  }
  if (!isValidDate(date)) {
    return "Please enter a valid date.";
  }
  const today = new Date().toISOString().slice(0, 10);
  if (date > today) {
    return "Date cannot be in the future.";
  }
  if (!SLOTS.includes(slot)) {
    return "Please choose a valid time slot.";
  }
  return null;
}

module.exports = { SLOTS, isValidDate, validateReading };
