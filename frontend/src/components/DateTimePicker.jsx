import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const FIVE_MINUTES = 5 * 60 * 1000;

const pad = (n) => String(n).padStart(2, '0');
// Same format as the browser's own fields, in local time: 2026-12-30T11:30, or 2026-12-30 without a time
const toValue = (d, dateOnly) => {
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return dateOnly ? date : `${date}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fromValue = (value) => new Date(value.includes('T') ? value : `${value}T00:00`);

const formatDate = (d, dateOnly) =>
  d.toLocaleString('en-US', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
    ...(!dateOnly && { hour: 'numeric', minute: '2-digit' }),
  });

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleString('en-US', { month: 'long' }));

/**
 * Date and time field. The value changes only when the user clicks OK.
 * With dateOnly it asks for a past date, such as a date of birth, and has no time.
 */
const DateTimePicker = ({ label, value, min, dateOnly = false, onChange }) => {
  const [draft, setDraft] = useState(null); // the date being chosen
  const [month, setMonth] = useState(null); // first day of the month on screen, null while closed
  const [earliest, setEarliest] = useState(null);
  const [error, setError] = useState('');
  const boxRef = useRef(null);
  const popupRef = useRef(null);
  const isOpen = month !== null;

  const close = () => {
    setMonth(null);
    setDraft(null);
    setError('');
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleMouseDown = (e) => {
      if (!boxRef.current?.contains(e.target)) close();
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Keep the OK button in view, also when a longer month or an error makes the calendar taller
  useEffect(() => {
    popupRef.current?.scrollIntoView({ block: 'nearest' });
  }, [month, error]);

  const open = () => {
    if (dateOnly) {
      const today = new Date();
      const shown = value ? fromValue(value) : new Date(today.getFullYear() - 20, 0, 1);
      setDraft(value ? shown : null); // no day is suggested, so a wrong one cannot be entered by accident
      setMonth(new Date(shown.getFullYear(), shown.getMonth(), 1));
      return;
    }
    const minDate = min ? new Date(min) : new Date();
    const suggested = new Date(Math.ceil(minDate.getTime() / FIVE_MINUTES) * FIVE_MINUTES);
    const start = value ? fromValue(value) : suggested;
    setEarliest(minDate);
    setDraft(start);
    setMonth(new Date(start.getFullYear(), start.getMonth(), 1));
  };

  const change = (update) => {
    const next = new Date(draft);
    update(next);
    setDraft(next);
    setError('');
  };

  const handleOk = () => {
    if (!draft) {
      setError('Choose a day first.');
      return;
    }
    if (!dateOnly && draft < earliest) {
      setError(`Choose ${formatDate(earliest)} or later.`);
      return;
    }
    onChange(toValue(draft, dateOnly));
    close();
  };

  const isDisabled = (day) => (dateOnly ? day > new Date() : day < startOfDay(earliest));

  const showMonth = (year, monthIndex) => {
    const next = new Date(year, monthIndex, 1);
    setMonth(next);
    if (!dateOnly || !draft) return;
    // The chosen day moves along, so that changing only the year works as expected
    const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
    const moved = new Date(next.getFullYear(), next.getMonth(), Math.min(draft.getDate(), lastDay));
    setDraft(isDisabled(moved) ? null : moved);
  };
  const moveMonth = (step) => showMonth(month.getFullYear(), month.getMonth() + step);

  const colors = { backgroundColor: 'var(--bg-color)', color: 'var(--text-color)', borderColor: 'var(--border-color)' };
  const selectClass = 'px-2 py-1.5 rounded-lg border text-sm outline-none';

  const renderDays = () => {
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return Array.from({ length: daysInMonth }, (_, i) => {
      const day = new Date(month.getFullYear(), month.getMonth(), i + 1);
      const isSelected = draft !== null && day.getTime() === startOfDay(draft).getTime();
      return (
        <button
          key={i}
          type="button"
          disabled={isDisabled(day)}
          aria-pressed={isSelected}
          onClick={() => {
            if (dateOnly) {
              setDraft(day);
              setError('');
            } else {
              change((d) => d.setFullYear(day.getFullYear(), day.getMonth(), day.getDate()));
            }
          }}
          style={i === 0 ? { gridColumnStart: day.getDay() + 1 } : undefined}
          className={`h-8 rounded-lg text-xs font-semibold disabled:opacity-25 ${
            isSelected ? 'bg-indigo-600 text-white' : 'enabled:hover:bg-indigo-500/20'
          }`}
        >
          {i + 1}
        </button>
      );
    });
  };

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={isOpen ? close : open}
        aria-label={`${label}: ${value ? formatDate(fromValue(value), dateOnly) : 'not selected'}`}
        aria-expanded={isOpen}
        className="w-full px-3 py-2 rounded-xl border text-xs outline-none flex items-center justify-between gap-2 text-left focus:border-indigo-500"
        style={{ ...colors, ...(value && { borderColor: '#10b981' }) }}
      >
        <span className={value ? 'font-semibold' : 'opacity-50'}>
          {value ? formatDate(fromValue(value), dateOnly) : dateOnly ? 'Select date' : 'Select date and time'}
        </span>
        {value ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <CalendarDays className="w-4 h-4 opacity-60" />}
      </button>

      {isOpen && (
        <div
          ref={popupRef}
          role="dialog"
          aria-label={label}
          className="absolute scroll-m-4 z-50 left-0 mt-2 w-72 max-w-full rounded-xl border p-3 shadow-2xl"
          style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text-color)', borderColor: 'var(--border-color)' }}
        >
          <div className="flex items-center justify-between mb-2">
            <button type="button" aria-label="Previous month" onClick={() => moveMonth(-1)} className="p-1.5 rounded-lg hover:bg-indigo-500/20">
              <ChevronLeft className="w-4 h-4" />
            </button>
            {dateOnly ? (
              <div className="flex gap-1.5">
                <select
                  aria-label="Month" className={selectClass} style={colors} value={month.getMonth()}
                  onChange={(e) => showMonth(month.getFullYear(), Number(e.target.value))}
                >
                  {MONTHS.map((name, i) => <option key={name} value={i}>{name}</option>)}
                </select>
                <select
                  aria-label="Year" className={selectClass} style={colors} value={month.getFullYear()}
                  onChange={(e) => showMonth(Number(e.target.value), month.getMonth())}
                >
                  {Array.from({ length: 121 }, (_, i) => new Date().getFullYear() - i).map((year) => (
                    <option key={year} value={year}>{year}</option>
                  ))}
                </select>
              </div>
            ) : (
              <span className="text-sm font-bold">{MONTHS[month.getMonth()]} {month.getFullYear()}</span>
            )}
            <button type="button" aria-label="Next month" onClick={() => moveMonth(1)} className="p-1.5 rounded-lg hover:bg-indigo-500/20">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center">
            {WEEKDAYS.map((day) => (
              <span key={day} className="text-[10px] font-bold opacity-50 py-1">{day}</span>
            ))}
            {renderDays()}
          </div>

          {!dateOnly && (
            <div className="flex items-center gap-1.5 mt-3 pt-3 border-t" style={{ borderColor: 'var(--border-color)' }}>
              <span className="text-xs font-bold mr-1">Time</span>
              <select
                aria-label="Hour" className={selectClass} style={colors} value={draft.getHours() % 12}
                onChange={(e) => change((d) => d.setHours(Number(e.target.value) + (d.getHours() >= 12 ? 12 : 0)))}
              >
                {Array.from({ length: 12 }, (_, h) => <option key={h} value={h}>{h || 12}</option>)}
              </select>
              <span>:</span>
              <select
                aria-label="Minute" className={selectClass} style={colors} value={draft.getMinutes()}
                onChange={(e) => change((d) => d.setMinutes(Number(e.target.value)))}
              >
                {Array.from({ length: 60 }, (_, m) => <option key={m} value={m}>{pad(m)}</option>)}
              </select>
              <select
                aria-label="AM or PM" className={selectClass} style={colors} value={draft.getHours() >= 12 ? 'PM' : 'AM'}
                onChange={(e) => change((d) => d.setHours((d.getHours() % 12) + (e.target.value === 'PM' ? 12 : 0)))}
              >
                <option>AM</option>
                <option>PM</option>
              </select>
            </div>
          )}

          <p className="text-xs mt-3 opacity-80">
            Selected: <strong>{draft ? formatDate(draft, dateOnly) : 'no day yet'}</strong>
          </p>
          {error && <p role="alert" className="text-xs font-semibold text-red-500 mt-2">{error}</p>}

          <div className="flex justify-end gap-2 mt-3">
            <button type="button" onClick={close} className="px-4 py-2 rounded-lg text-xs font-bold opacity-70 hover:opacity-100">
              Cancel
            </button>
            <button type="button" onClick={handleOk} className="px-6 py-2 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white">
              OK
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default DateTimePicker;
