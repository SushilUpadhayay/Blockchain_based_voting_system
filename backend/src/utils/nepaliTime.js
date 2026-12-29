/** Format a date for people, e.g. "29 December 2026 at 5:00 pm NPT". */
const formatNepaliTime = (date) =>
  `${new Date(date).toLocaleString('en-GB', {
    timeZone: 'Asia/Kathmandu',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })} NPT`;

module.exports = { formatNepaliTime };
